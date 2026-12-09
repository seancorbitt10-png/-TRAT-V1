/** Sits on the topographic background with nothing else on it. */
export default function ComingSoon({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="grid h-full min-h-[420px] place-items-center text-center">
      <div>
        <p className="m-0 text-lg font-semibold text-muted">{title}</p>
        <h1 className="mt-2 text-[clamp(44px,8vw,96px)] leading-none">Coming soon</h1>
        <p className="mx-auto mt-5 max-w-[46ch] text-muted">{blurb}</p>
      </div>
    </div>
  );
}
