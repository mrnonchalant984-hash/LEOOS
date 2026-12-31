import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Complaints & Refund Requests | Braverton',
  description: 'Submit a Braverton complaint or refund request.',
};

export default function ComplaintsLayout({ children }: { children: ReactNode }) {
  return children;
}
