'use client';
import dynamic from 'next/dynamic';

const Jogo3D = dynamic(() => import('../../components/Jogo3D'), { ssr: false });

export default function Page() {
  return <Jogo3D />;
}
