import { fitType } from '@/common/helpers/poster-seed';

/** An event's name as large as its column allows, whether it is one short word or six long ones. */
export function Headline({ children, as: Tag = 'h1', max = 22, className = '' }: { children: string; as?: 'h1' | 'h2'; max?: number; className?: string }) {
  const size = fitType(children, { width: 100, height: 64, max, glyph: 0.6, leading: 0.95 });
  return (
    <div className={`@container ${className}`}>
      <Tag className="display !leading-[0.95]" style={{ fontSize: `${size}cqw` }}>
        {children}
      </Tag>
    </div>
  );
}
