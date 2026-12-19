import '@fontsource/saira/400.css';
import '@fontsource/saira/500.css';
import '@fontsource/saira/600.css';
import '@fontsource/saira-semi-condensed/400.css';
import '@fontsource/saira-semi-condensed/500.css';
import '@fontsource/saira-semi-condensed/600.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { followTheme } from './calls';

followTheme();
createRoot(document.getElementById('root')!).render(<App />);
