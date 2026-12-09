import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { loadPublicProfile } from "@/lib/profiles";

export default async function ProfileLayout({
  params,
  children,
}: {
  params: Promise<{ username: string }>;
  children: React.ReactNode;
}) {
  const { username } = await params;
  const { profile, isOwner } = await loadPublicProfile(username);

  return (
    <div className="mx-auto max-w-[1800px] px-5 pb-24 md:px-8">
      {isOwner && !profile.is_public && (
        <div className="eyebrow -mx-5 mb-2 bg-accent px-5 py-2 text-ink md:-mx-8 md:px-8">
          Preview — your profile is private, so only you can see this page.{" "}
          <Link href="/vault/settings" className="underline underline-offset-4">
            Make it public
          </Link>
        </div>
      )}
      <header className="flex items-center justify-between py-6">
        <Link href={`/${profile.username}`} className="text-sm">
          {profile.display_name ?? profile.username}
        </Link>
        <div className="flex items-center gap-5 text-sm">
          {isOwner && (
            <Link href="/vault" className="link-quiet">
              Back to vault
            </Link>
          )}
          <Wordmark />
        </div>
      </header>
      {children}
    </div>
  );
}
