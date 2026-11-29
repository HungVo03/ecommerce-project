'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useStaffAuth, isCustomerActor } from '../../context/StaffAuthContext';
import CustomerPortal from '../backoffice/components/CustomerPortal';

export default function MemberLoungePage() {
  const router = useRouter();
  const { actor, isAuthenticated, isLoading } = useStaffAuth();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated || !actor) {
      router.replace('/login?redirect=/hoi-vien');
      return;
    }
    if (!isCustomerActor(actor)) {
      router.replace('/backoffice');
    }
  }, [isLoading, isAuthenticated, actor, router]);

  if (isLoading || !isAuthenticated || !actor || !isCustomerActor(actor)) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] p-8 space-y-4">
          <div className="h-4 w-40 rounded-[6px] bg-[#F0EBE1] dark:bg-[#262421]" />
          <div className="h-8 w-64 rounded-[8px] bg-[#F0EBE1] dark:bg-[#262421]" />
          <div className="h-24 w-full rounded-[12px] bg-[#FAF8F5] dark:bg-[#161513]" />
        </div>
      </div>
    );
  }

  return <CustomerPortal />;
}
