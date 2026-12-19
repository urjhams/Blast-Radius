import { DecisionScreen } from './DecisionScreen';
import { Home } from './Home';
import { useAnalysis } from './useAnalysis';

export function App() {
  const analysis = useAnalysis();
  return analysis.step === 'home' ? <Home /> : <DecisionScreen analysis={analysis} />;
}
