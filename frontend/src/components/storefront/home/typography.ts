import styles from './home.module.css';

export type TextStyleName =
  | 'heading-1'
  | 'heading-2'
  | 'heading-3'
  | 'heading-4'
  | 'heading-5'
  | 'heading-6'
  | 'title-1'
  | 'title-2'
  | 'title-3'
  | 'title-4'
  | 'title-5'
  | 'body-1'
  | 'body-2'
  | 'body-3'
  | 'body-4'
  | 'body-5'
  | 'body-6'
  | 'body-7'
  | 'button-lg'
  | 'button-md'
  | 'button-sm'
  | 'button-xsm'
  | 'caption-1'
  | 'caption-2'
  | 'caption-3'
  | 'caption-4'
  | 'caption-5';

/** Resolve a B1 named text style to its CSS module class. */
export function tx(name: TextStyleName): string {
  return styles[name] ?? '';
}

export { styles as homeStyles };
