import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'gold' | 'ghost' | 'subtle' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

type CommonProps = {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Shows a spinner, keeps the width, sets aria-busy and blocks clicks. */
  loading?: boolean
  /** Stretch to the container width. */
  block?: boolean
  /** Square icon-only button. Pass an aria-label. */
  iconOnly?: boolean
  /** Rendered before / after the label (e.g. <Icon icon={Plus} />). */
  icon?: ReactNode
  iconRight?: ReactNode
  className?: string
  children?: ReactNode
}

export type ButtonAsButtonProps = CommonProps &
  Omit<ComponentProps<'button'>, keyof CommonProps> & { href?: undefined }

export type ButtonAsLinkProps = CommonProps &
  Omit<ComponentProps<typeof Link>, keyof CommonProps | 'href'> & {
    href: ComponentProps<typeof Link>['href']
    /** Renders aria-disabled and drops the href. */
    disabled?: boolean
  }

export type ButtonProps = ButtonAsButtonProps | ButtonAsLinkProps

export function buttonClassName({
  variant = 'primary',
  size = 'md',
  block,
  iconOnly,
  className,
}: Pick<CommonProps, 'variant' | 'size' | 'block' | 'iconOnly' | 'className'>) {
  return [
    'fg-button',
    `fg-button--${variant}`,
    `fg-button--${size}`,
    block && 'fg-button--block',
    iconOnly && 'fg-button--icon',
    className,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * The one button. Server-component safe (no hooks), works as a
 * <button> or, with `href`, as a next/link <Link>.
 *
 *   <Button onClick={save} loading={saving}>Save</Button>
 *   <Button href="/bookings/new" variant="gold" icon={<Icon icon={Plus} />}>New booking</Button>
 *   <Button variant="danger" size="sm">Delete</Button>
 */
export function Button(props: ButtonProps) {
  const {
    variant,
    size,
    loading = false,
    block,
    iconOnly,
    icon,
    iconRight,
    className,
    children,
    ...rest
  } = props

  const cls = buttonClassName({ variant, size, block, iconOnly, className })
  const inner = (
    <>
      <span className="fg-button-label">
        {icon}
        {children}
        {iconRight}
      </span>
      {loading && (
        <span className="fg-button-spinner" aria-hidden="true">
          <span className="fg-spinner" />
        </span>
      )}
    </>
  )

  if (rest.href !== undefined) {
    const { href, disabled, onClick, ...linkRest } = rest as Omit<ButtonAsLinkProps, keyof CommonProps>
    const inert = disabled || loading
    if (inert) {
      return (
        <a
          {...(linkRest as ComponentProps<'a'>)}
          className={cls}
          aria-disabled="true"
          aria-busy={loading || undefined}
          role="link"
        >
          {inner}
        </a>
      )
    }
    return (
      <Link href={href} onClick={onClick} className={cls} {...linkRest}>
        {inner}
      </Link>
    )
  }

  const { type = 'button', disabled, onClick, ...buttonRest } = rest as Omit<ButtonAsButtonProps, keyof CommonProps>
  return (
    <button
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      {...buttonRest}
    >
      {inner}
    </button>
  )
}
