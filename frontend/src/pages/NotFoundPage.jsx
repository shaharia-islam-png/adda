import { Link } from "react-router-dom";
import Button from "../components/common/Button.jsx";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-mint-100 p-8 text-center">
      <p className="text-7xl font-black text-lime-500">404</p>
      <h1 className="mt-3 text-2xl font-black text-olive-700">This page wandered off</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">
        The page you're looking for doesn't exist or was moved. Let's get you back to your conversations.
      </p>
      <Link to="/app/chat" className="btn-primary mt-6">
        Back to ADDA
      </Link>
    </div>
  );
}
