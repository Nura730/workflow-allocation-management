import { redirect } from "next/navigation";

export default function ObsoleteMfaSetupRedirectPage() {
  redirect("/dashboard");
}
