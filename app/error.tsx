"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="lead">
      <h1>This page couldn&rsquo;t load</h1>
      <p>The database didn&rsquo;t answer. Your data is safe. If this is a new deployment, check that DATABASE_URL is set.</p>
      <div><button className="btn main" onClick={reset}>Try again</button></div>
    </section>
  );
}
