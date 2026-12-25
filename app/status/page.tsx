import { LEOAppShell } from '@/components/LEOAppShell';
import { ServiceLiveness } from '@/components/ServiceLiveness';

export const dynamic = 'force-dynamic';

export default function Status() {
  return <LEOAppShell title="System Status" subtitle="Verified application availability.">
    <div className="page-hero">
      <span className="mini-label">Operational transparency</span>
      <h2>Braverton application status.</h2>
      <p>Only the application health endpoint is checked here. Service status is monitored by Braverton operations using the live application health endpoint. External provider status is not displayed unless a real provider health check is available.</p>
    </div>
    <ServiceLiveness />
  </LEOAppShell>;
}
