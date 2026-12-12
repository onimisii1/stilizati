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
    <>
      <div aria-hidden className="hazard h-2" />
      <div className="mx-auto max-w-[1800px] px-5 pb-24 md:px-8">
        {isOwner && !profile.is_public && (
          <div className="eyebrow -mx-5 mb-2 bg-accent px-5 py-2 text-on-accent md:-mx-8 md:px-8">
            Preview — your profile is private, so only you can see this page.{" "}
            <Link href="/vault/settings" className="underline underline-offset-4">
              Make it public
            </Link>
          </div>
        )}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-concrete py-5">
          <Link href={`/${profile.username}`} className="sign">
            <b>@</b>
            <span>{profile.display_name ?? profile.username}</span>
          </Link>
          <div className="flex items-center gap-5">
            {isOwner && (
              <Link href="/vault" className="eyebrow link-quiet font-bold">
                ← Back to vault
              </Link>
            )}
            <Wordmark />
          </div>
        </header>
        {children}
      </div>
    </>
  );
}
