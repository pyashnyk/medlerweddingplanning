export function ReadFailed({ message }: { message: string }) {
  return (
    <div role="alert" className="border-l-4 border-burgundy bg-white p-6">
      <h1 className="font-display text-3xl font-semibold text-burgundy">Your sheet didn&apos;t load</h1>
      <p className="mt-2">{message}</p>
    </div>
  );
}
