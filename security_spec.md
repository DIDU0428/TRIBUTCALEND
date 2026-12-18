# Security Specification (TRIBUTCALEND Firestore Rules)

## 1. Data Invariants
- `/users/{userId}`: Only the owning authenticated user or a verified admin (`didu0428@gmail.com` with `email_verified == true` or `/admins/{uid}`) may read a user document; only verified admins may list all users. Normal self-creation locks `plan: "free"`, `isPremium: false`, `role: "user"`, and forbids injecting `isAdmin`, `accessStatus`, or `accessNote`; verified Super Admin (`didu0428@gmail.com`) may self-initialize `role: "super_admin"`, `isAdmin: true`, `plan: "premium"`, `isPremium: true`. Self-updates cannot alter `uid`, `email`, `role`, `isAdmin`, `accessStatus`, `accessNote`, `giftReason`, or `createdAt`, and cannot escalate `plan` / `isPremium` unless atomically accompanied by a valid `/wompiPayments/{paymentId}` confirmation document verified via `existsAfter()`. Includes bounded `country` and Web Push status/subscription metadata (`pushPermissionStatus`, `pushSubscribed`, `pushDeviceLabel`, `pushEndpoint`, `pushUpdatedAt`).
- `/users/{userId}/folders/{folderId}`: Master-gated by parent `/users/{userId}`. Only the owning user or verified admin may read, list, create, or update annual tax folders (`declarations` <= 60, `documents` <= 80, `checklistStates` <= 40); only verified admins may delete folders. Non-owners are strictly denied.
- `/users/{userId}/notifications/{notificationId}`: Master-gated by parent `/users/{userId}`. Only the owning user or verified admin may read, list, or create validated real-time in-app bell notifications; updates are strictly limited to toggling `read` (`bool`); only verified admins may delete notifications.
- `/tax_calendars/{yearId}`: Signed-in users may read/list published DIAN calendar tables (`isPublished == true`); ONLY verified admins may create, update, or delete calendar tables (`entries` <= 600).
- `/mail_queue/{mailId}`: Verified admins may read, list, create, update, or delete any queued email (including monthly newsletters, courtesy gifts, and payment approvals). Authenticated owners may read/list their own (`resource.data.targetUid == request.auth.uid`) and create their own `welcome`, `deadline_alert`, or `premium_activated` email records (`incoming().targetUid == request.auth.uid && incoming().createdBy == request.auth.uid`).
- `/whatsapp_notifications/{waId}`: Verified admins may read, list, create, update, or delete any WhatsApp notification. Authenticated owners may read/list their own (`resource.data.targetUid == request.auth.uid`) and create their own notifications (`incoming().targetUid == request.auth.uid && incoming().createdBy == request.auth.uid`).
- `/wompiPayments/{paymentId}`: Owners (`ownerId == request.auth.uid`) or verified admins may read/list; owners or admins may create payment confirmation records with valid reference (`>= 3` chars), tier (`premium_monthly` or `premium_annual`), and COP amount (`5000`, `50000`, `75000`, or `0` for `admin_gift` by admin). Records are immutable once created (`update`/`delete` denied for non-admins).
- `/consultations/{consultationId}`: Only the submitting owner (`ownerId == request.auth.uid`) or a verified admin may read or list consultations. Users cannot mutate status after submission; only verified admins may transition `status` to `'reviewed'`.
- `/taxYears/{yearId}`: Signed-in users can read/list active tax year folders (`isActive == true`), while only verified admins can create, update, or delete global year folders and annual COP thresholds.
- `/aiKnowledge/{entryId}`: Signed-in users can read/list active AI training entries (`isActive == true`, optional `imageUrl`/`videoUrl`/`mediaType`/`sectionType`), while only verified admins can create, update, or delete AI knowledge base entries.
- `/faqItems/{faqId}`: Signed-in users can read/list published FAQs (`isPublished == true`), while only verified admins can create, update, or delete FAQ entries.
- `/news/{newsId}`: Signed-in users can read/list published news (`isPublished == true`), while only verified admins can create, update, or delete news articles.
- `/crmClients/{clientId}`: Exclusively readable (`get`, `list`) and writable (`create`, `update`, `delete`) by verified admin.
- `/externalAccountants/{accountantId}`: Exclusively readable (`get`, `list`) and writable (`create`, `update`, `delete`) by verified admin.
- `/appointments/{appointmentId}`: Owners (`ownerId == request.auth.uid`) or verified admins may read/list; authenticated owners may create their own appointments (`confirmada` or `pendiente_pago`); only verified admins may assign external accountants, edit meeting links, update attendance/payouts, or delete, while owners may finalize Wompi payment metadata.
- `/appConfig/{configId}` and `/config/{configId}`: Signed-in users may read (`get`) global configuration documents (including maintenance mode, Wompi URLs, notification templates, automation schedule config, and disabled module switches), `list` is disabled, and ONLY verified admins may create, update, or delete configuration documents.
- `/adminTasks/{taskId}`: Exclusively readable and writable by verified admin (`ownerAdminUid == request.auth.uid` on create, immutable `ownerAdminUid` & `createdAt`).
- `/adminActivityLogs/{logId}`: Exclusively readable and creatable/deletable by verified admin; immutable (`update` always denied).

## 2. "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/u1`, `/tax_calendars/2027`, `/mail_queue/m1`, `/adminTasks/t1`.
2. Non-admin `list` or `get` query on `/users`, `/crmClients`, `/adminTasks`, or `/adminActivityLogs` attempting to scrape client PII or internal operations data.
3. Non-owner `get` or `create` on `/users/otherUid/folders/2026` trying to read or tamper with another user's annual declarations.
4. User signup on `/users/u1` injecting `role: "admin"`, `isPremium: true`, or `accessStatus: "active"`.
5. User update on `/users/u1` modifying `plan: "premium"` without an atomic `/wompiPayments/{paymentId}` confirmation document.
6. User update on `/users/u1` modifying `role: "admin"`, `accessStatus: "active"` (unsuspending self), or injecting ghost field `shadowAdmin: true`.
7. Spoof attack with unverified email `didu0428@gmail.com` (`email_verified: false`) writing `/tax_calendars/2027`, `/adminTasks/t1`, or `/mail_queue/m1`.
8. Regular user (free or premium) attempting `create`, `update`, or `delete` on `/tax_calendars/2027`, `/taxYears/2027`, `/crmClients/c1`, `/adminTasks/t1`, or `/appConfig/general`.
9. Regular user attempting `create` on `/mail_queue/m1` with `targetUid: "otherUid"` or `templateType: "monthly_newsletter"`.
10. Regular user attempting `list` on `/mail_queue` or `/whatsapp_notifications` without scoping `targetUid == request.auth.uid`.
11. Admin or user attempting `update` on `/adminActivityLogs/{logId}` (audit trail immutability violation).
12. Client-forged `createdAt` / `updatedAt` timestamp not equal to `request.time`.
