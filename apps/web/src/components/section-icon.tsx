import { Icon, type IconName, type IconProps } from './icons';

const sections = {
  learn: 'BookOpen',
  translate: 'Messages',
  dictionary: 'Book',
  quests: 'ListChecks',
} satisfies Record<string, IconName>;

export type SectionIconName = keyof typeof sections;

type SectionIconProps = IconProps & {
  name: SectionIconName;
  size?: number;
};

export function SectionIcon({ name, size = 24, className = '', ...props }: SectionIconProps) {
  return (
    <Icon
      name={sections[name]}
      size={size}
      className={`qolym-section-icon ${className}`.trim()}
      {...props}
    />
  );
}
