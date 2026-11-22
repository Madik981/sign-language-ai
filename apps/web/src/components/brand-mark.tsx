import Image from 'next/image';
import mark from '../../public/brand/qolym-mark.png';

export function BrandMark() {
  return (
    <Image
      src={mark}
      alt=""
      width={56}
      height={56}
      sizes="56px"
      loading="eager"
      className="brand-mark"
    />
  );
}
