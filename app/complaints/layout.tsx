import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Complaints & Refund Requests | Braverton',
  description: 'Submit a Braverton complaint or refund request.',
};

export default function ComplaintsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
