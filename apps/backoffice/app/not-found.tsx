export default function NotFound() {
  return (
    <section>
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-foreground/70">
        The page you are looking for does not exist or has moved.
      </p>
      <a href="/" className="mt-4 inline-block text-sm font-medium text-primary underline underline-offset-4">
        Back to the home page
      </a>
    </section>
  );
}
