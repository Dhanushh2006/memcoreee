import React from 'react';
import { AppShell } from './components/Layout/AppShell';
import { RuntimeProvider, useRuntime } from './context/RuntimeContext';
import { Documentation } from './pages/Documentation';
import { GarbageCollector } from './pages/GarbageCollector';
import { HeapExplorer } from './pages/HeapExplorer';
import { Overview } from './pages/Overview';
import { Playground } from './pages/Playground';
import { Profiler } from './pages/Profiler';
import { Workloads } from './pages/Workloads';

const ActivePageRouter: React.FC = () => {
  const { activePage } = useRuntime();

  switch (activePage) {
    case 'overview':
      return <Overview />;
    case 'playground':
      return <Playground />;
    case 'heap':
      return <HeapExplorer />;
    case 'collector':
      return <GarbageCollector />;
    case 'profiler':
      return <Profiler />;
    case 'workloads':
      return <Workloads />;
    case 'docs':
      return <Documentation />;
  }
};

export default function App() {
  return (
    <RuntimeProvider>
      <AppShell>
        <ActivePageRouter />
      </AppShell>
    </RuntimeProvider>
  );
}
