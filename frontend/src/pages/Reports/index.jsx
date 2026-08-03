import { Navigate } from 'react-router-dom';

/** Reports landing — salesperson reports is the primary view for now. */
export default function Reports() {
  return <Navigate to="/reports/salesperson" replace />;
}
