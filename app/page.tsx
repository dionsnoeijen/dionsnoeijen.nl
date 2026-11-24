import Scene from "@/components/Scene";

export default function Home() {
  return (
    <main className="relative flex flex-1 items-center justify-center">
      <div className="absolute inset-0">
        <Scene />
      </div>
      <h1 className="relative text-4xl font-semibold tracking-tight">
        Dion Snoeijen
      </h1>
    </main>
  );
}
