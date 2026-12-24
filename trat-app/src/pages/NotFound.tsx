import { Link } from 'react-router-dom';
import { PublicShell, Sheet } from '../components/PublicShell';

export function NotFoundBody() {
  return (
    <>
      <h1>This page doesn't exist</h1>
      <p className="m-0 mt-3 text-[16.5px] text-muted">The link may be old, or part of it may be missing.</p>
      <Link to="/" className="btn btn-primary mt-6">Go to the home page</Link>
    </>
  );
}
export default function NotFound() {
  return <PublicShell seed="lost"><Sheet><NotFoundBody /></Sheet></PublicShell>;
}
