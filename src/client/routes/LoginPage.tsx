import { Navigate } from "react-router";
import { useAuth } from "../auth-context";
import { Die } from "../components/Die";
import { Button } from "../components/dads/Button";

export function LoginPage() {
  const { status } = useAuth();

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4">
      <h1 className="flex items-center gap-3 text-2xl font-bold">
        <Die className="size-8 text-action" />
        さーばるボドゲ部
      </h1>
      <Button asChild variant="solid-fill">
        <a href="/auth/login">Discordでログイン</a>
      </Button>
    </main>
  );
}
