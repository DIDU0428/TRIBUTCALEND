import { SuperAdminPanel, type SuperAdminPanelProps } from '../components/SuperAdminPanel';
import { AdminChannelsPanel } from '../components/AdminChannelsPanel';

export function AdminPage(props: SuperAdminPanelProps) {
  return (
    <div className="space-y-6">
      <SuperAdminPanel {...props} />
      <AdminChannelsPanel />
    </div>
  );
}