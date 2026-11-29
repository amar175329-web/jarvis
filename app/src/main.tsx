import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui.css';
import '../../features/core-workspace/today/ui/today.css';
import '../../features/core-workspace/task-manager/ui/task-manager.css';
import '../../features/core-workspace/insights/ui/insights.css';
import { App } from './App';

createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode><App /></StrictMode>);
