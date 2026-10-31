import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="font-medium">Bu kodla aktif bir hisse bulunamadı.</p>
      <Link href="/hisseler" className="btn">Hisselere dön</Link>
    </div>
  );
}
