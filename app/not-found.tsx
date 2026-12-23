import Link from "next/link";
export default function NotFound() {
  return (
    <section className="lead">
      <h1>Nothing at this address</h1>
      <p>The house may have been combined with another, or its import rolled back. <Link href="/houses">See all houses</Link></p>
    </section>
  );
}
