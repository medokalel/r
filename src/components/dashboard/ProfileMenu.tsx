import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { AppIcon, LogoutIcon, type AppIconComponent } from '@/components/icons'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useDirection } from '@/context/DirectionContext'
import { clearAuthSession } from '@/lib/authStorage'
import { clearPendingRegistration } from '@/lib/pendingRegistrationStorage'

interface ProfileMenuProps {
  name: string
  /** Beside the avatar in the header, under the name. */
  caption?: string
  /** Lines under the name inside the menu; empty ones and repeats of the name are left out. */
  details: string[]
  links: { label: string; icon: AppIconComponent; to: string }[]
}

const itemClass =
  'flex cursor-pointer select-none items-center gap-3 rounded-[8px] px-3 py-2.5 text-[14px] font-medium outline-none'

/** The account menu behind the avatar at the top of every page. */
export function ProfileMenu({ name, caption, details, links }: ProfileMenuProps) {
  const { t } = useTranslation()
  const { dir } = useDirection()
  const navigate = useNavigate()

  const handleLogout = () => {
    clearAuthSession()
    clearPendingRegistration()
    navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu.Root modal={false} dir={dir}>
      <DropdownMenu.Trigger
        aria-label={name || t('nav.profile')}
        className="group flex items-center gap-3 rounded-[12px] px-2 py-1 transition-colors hover:bg-[#f3f6fd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:bg-[#f3f6fd]"
      >
        <span className="hidden text-end lg:block">
          <span className="block whitespace-nowrap text-body-3-medium text-neutral-900 transition-colors group-hover:text-primary">{name}</span>
          {caption && <bdi className="block whitespace-nowrap text-body-3 text-neutral-600">{caption}</bdi>}
        </span>
        <UserAvatar alt="" className="size-12 border-2 transition-transform group-hover:scale-[1.03] sm:size-14" />
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(300px,calc(100vw-24px))] rounded-[16px] border border-[#ececec] bg-white p-2 text-start shadow-[0_10px_30px_rgba(0,0,0,0.12)]"
        >
          <DropdownMenu.Label className="mb-1 flex items-center gap-3 border-b border-[#ececec] px-3 pb-3 pt-2">
            <UserAvatar alt="" className="size-12" />
            <span className="min-w-0">
              <bdi className="block truncate text-[15px] font-semibold text-neutral-900">{name}</bdi>
              {details
                .filter((line) => line && line !== name)
                .map((line) => (
                  <bdi key={line} className="block truncate text-[13px] font-normal text-neutral-500">{line}</bdi>
                ))}
            </span>
          </DropdownMenu.Label>

          {links.map((link) => (
            <DropdownMenu.Item key={link.to} asChild className={`${itemClass} text-neutral-800 data-[highlighted]:bg-[#f3f6fd] data-[highlighted]:text-primary`}>
              <Link to={link.to}>
                <AppIcon icon={link.icon} size={20} />
                {link.label}
              </Link>
            </DropdownMenu.Item>
          ))}

          <DropdownMenu.Separator className="my-1 h-px bg-[#ececec]" />
          <DropdownMenu.Item onSelect={handleLogout} className={`${itemClass} text-error-500 data-[highlighted]:bg-[#fef2f2]`}>
            <AppIcon icon={LogoutIcon} size={20} />
            {t('nav.logout')}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
