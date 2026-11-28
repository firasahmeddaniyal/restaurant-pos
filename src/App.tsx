import { useEffect } from 'react';
import { PosProvider, usePos } from '@/store/posStore';
import { AppShell } from '@/components/layout/AppShell';
import { PosHomeView } from '@/components/pos/PosHomeView';
import { MenuWorkbenchView } from '@/components/pos/MenuWorkbenchView';
import { BillingView } from '@/components/pos/BillingView';
import { KitchenKotView } from '@/components/kot/KitchenKotView';
import { OrdersView } from '@/components/orders/OrdersView';
import { OwnerReportsView } from '@/components/owner/OwnerReportsView';
import { MenuManagementView } from '@/components/owner/MenuManagementView';
import { SettingsView } from '@/components/owner/SettingsView';

function PosRouter() {
  const { activeTab, posSubView } = usePos();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, posSubView]);

  if (activeTab === 'ORDERS') return <OrdersView />;
  if (activeTab === 'KOT') return <KitchenKotView />;
  if (activeTab === 'MENU') return <MenuManagementView />;
  if (activeTab === 'REPORTS') return <OwnerReportsView />;
  if (activeTab === 'SETTINGS') return <SettingsView />;

  if (posSubView === 'MENU') return <MenuWorkbenchView />;
  if (posSubView === 'BILLING') return <BillingView />;
  return <PosHomeView />;
}

export function App() {
  return (
    <PosProvider>
      <AppShell>
        <PosRouter />
      </AppShell>
    </PosProvider>
  );
}

export default App;
