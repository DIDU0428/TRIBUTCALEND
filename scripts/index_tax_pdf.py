import argparse
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from pypdf import PdfReader

STOPWORDS = {
    "de", "la", "que", "el", "en", "y", "a", "los", "del", "se", "las", "por",
    "un", "para", "con", "no", "una", "su", "al", "lo", "como", "mas", "pero",
    "sus", "le", "ya", "o", "este", "si", "porque", "esta", "entre", "cuando",
    "muy", "sin", "sobre", "tambien", "me", "hasta", "hay", "donde", "quien",
    "desde", "todo", "nos", "durante", "todos", "uno", "les", "ni", "contra",
    "otros", "ese", "eso", "ante", "ellos", "e", "esto", "mi", "antes", "algunos",
    "que", "unos", "yo", "otro", "otras", "otra", "el", "tanto", "esa", "estos",
    "mucho", "quienes", "nada", "muchos", "cual", "poco", "ella", "estar", "estas",
    "algunas", "algo", "nosotros", "son", "fue", "ser", "esta", "estan", "sido",
    "puede", "pueden", "debe", "deben", "tener", "tiene", "hacer", "cada", "cuyo",
}

TOPIC_RULES = [
    ("Topes y obligados", ["obligado", "tope", "uvt", "declarar", "consignacion", "patrimonio bruto", "consumo", "tarjeta"]),
    ("Renta exenta y deducciones", ["exenta", "deduccion", "dependiente", "medicina prepagada", "vivienda", "afc", "fvp", "40%", "1.340", "1340"]),
    ("Cédula general", ["cedula general", "trabajo", "capital", "no laboral", "honorario", "salario", "renta liquida"]),
    ("Pensiones", ["pension", "pensiones", "1.000 uvt", "1000 uvt", "jubilacion"]),
    ("Dividendos", ["dividendo", "participacion", "subcedula"]),
    ("Ganancia ocasional", ["ganancia ocasional", "herencia", "loteria", "donacion", "venta de inmueble", "15%"]),
    ("Patrimonio", ["patrimonio", "bienes", "deuda", "pasivo", "avaluo", "predial", "vehiculo", "inmueble"]),
    ("Anticipo y sanciones", ["sancion", "extemporaneidad", "interes", "mora", "anticipo", "correccion", "emplazamiento"]),
    ("Retención en la fuente", ["retencion", "autorretencion", "certificado de ingresos", "220"]),
    ("Plazos y vencimientos", ["vencimiento", "plazo", "calendario", "digito", "nit", "agosto", "septiembre", "octubre"]),
]

def normalize_text(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in nfkd if not unicodedata.combining(c))

def detect_topic(norm_text: str) -> str:
    best_topic, best_score = "General", 0
    for topic, cues in TOPIC_RULES:
        score = sum(1 for c in cues if c in norm_text)
        if score > best_score:
            best_topic, best_score = topic, score
    return best_topic

def extract_keywords(norm_text: str, limit: int = 16) -> list[str]:
    words = re.findall(r"[a-z0-9]{3,}", norm_text)
    filtered = [w for w in words if w not in STOPWORDS and not w.isdigit()]
    return [w for w, _ in Counter(filtered).most_common(limit)]

def clean_page_text(raw: str) -> str:
    text = re.sub(r"[ \t]+", " ", raw or "")
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()

def chunk_text(text: str, max_chars: int = 1100, overlap: int = 150) -> list[str]:
    if len(text) <= max_chars:
        return [text]
    chunks, start = [], 0
    while start < len(text):
        end = min(len(text), start + max_chars)
        if end < len(text):
            cut = max(text.rfind(". ", start, end), text.rfind("\n", start, end))
            if cut > start + int(max_chars * 0.55):
                end = cut + 1
        piece = text[start:end].strip()
        if len(piece) >= 180:
            chunks.append(piece)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks

def main():
    parser = argparse.ArgumentParser(description="Indexa guías PDF tributarias para DIDU IA (RAG híbrido).")
    parser.add_argument("pdf", help="Ruta al archivo PDF")
    parser.add_argument("--anio", type=int, required=True, help="Año gravable (ej. 2025)")
    parser.add_argument("--vigencia", default="", help="Año de presentación/vigencia (ej. 2026)")
    parser.add_argument("--fuente", default="", help="Nombre legible de la fuente")
    parser.add_argument("--out", default="src/data/didu_knowledge_base.json", help="Archivo JSON de salida")
    args = parser.parse_args()

    pdf_path = Path(args.pdf)
    if not pdf_path.exists():
        raise FileNotFoundError(f"No existe el PDF: {pdf_path}")

    fuente = args.fuente.strip() or pdf_path.stem
    vigencia = args.vigencia.strip() or str(args.anio + 1)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    # Cargar base existente y reemplazar solo (anioGravable, fuente) para permitir múltiples años
    existing = []
    if out_path.exists():
        try:
            existing = json.loads(out_path.read_text(encoding="utf-8"))
        except Exception:
            existing = []
    kept = [
        item for item in existing
        if not (item.get("anioGravable") == args.anio and item.get("fuente") == fuente)
    ]

    reader = PdfReader(str(pdf_path))
    total_pages = len(reader.pages)
    new_chunks = []

    for page_idx, page in enumerate(reader.pages, start=1):
        raw = page.extract_text() or ""
        cleaned = clean_page_text(raw)
        if len(cleaned) < 180:
            continue
        for c_idx, piece in enumerate(chunk_text(cleaned), start=1):
            norm = normalize_text(piece)
            new_chunks.append({
                "id": f"ag{args.anio}-p{page_idx:04d}-c{c_idx:02d}",
                "anioGravable": args.anio,
                "vigencia": vigencia,
                "vigente": True,
                "fuente": fuente,
                "pagina": page_idx,
                "tema": detect_topic(norm),
                "keywords": extract_keywords(norm),
                "texto": piece,
            })
        if page_idx % 50 == 0 or page_idx == total_pages:
            print(f"Procesadas {page_idx}/{total_pages} páginas...")

    final_data = kept + new_chunks
    out_path.write_text(json.dumps(final_data, ensure_ascii=False), encoding="utf-8")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"\nOK: {len(new_chunks)} fragmentos nuevos de '{fuente}' (AG {args.anio}, vigencia {vigencia}).")
    print(f"Total en base de conocimiento: {len(final_data)} fragmentos ({size_mb:.2f} MB) -> {out_path}")

if __name__ == "__main__":
    main()
