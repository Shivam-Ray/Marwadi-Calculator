import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the cash rotation simulator', () => {
  render(<App />);
  expect(screen.getByText(/being marwadi simulator/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /learning/i })).toBeInTheDocument();
});
