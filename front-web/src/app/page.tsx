import { redirect } from "next/navigation";

type HomeProps = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

export default async function Home({ searchParams }: HomeProps) {
  const sp = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === "string") {
      query.set(key, value);
    } else if (Array.isArray(value) && value[0]) {
      query.set(key, value[0]);
    }
  }

  const qs = query.toString();
  redirect(qs ? `/signin?${qs}` : "/signin");
}
