import { COMPANY_NAME, OBJECT_NAME } from "../lib/siteConfig";
import { EditIcon, LogoutIcon, RefreshIcon } from "./Icons";

interface AppHeaderProps {
  updatedAt?: string;
  authenticated: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onRefresh: () => void;
  onLogout: () => void;
}

function updatedLabel(value?: string): string {
  if (!value) return "Дані завантажуються";
  return `Оновлено ${new Intl.DateTimeFormat("uk-UA", {
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))}`;
}

export function AppHeader({
  updatedAt,
  authenticated,
  isEditing,
  onEdit,
  onRefresh,
  onLogout,
}: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="brand-block">
        {COMPANY_NAME ? <div className="brand-mark" aria-hidden="true">{COMPANY_NAME.charAt(0)}</div> : null}
        <div className="brand-copy">
          {COMPANY_NAME ? <span className="company-name">{COMPANY_NAME}</span> : null}
          <h1>Графік виконання креслень</h1>
          <p className="object-name">Об’єкт: {OBJECT_NAME}</p>
        </div>
      </div>
      <div className="header-actions">
        <span className="updated-label">{updatedLabel(updatedAt)}</span>
        {!isEditing ? (
          <button className="button primary" type="button" onClick={onEdit}>
            <EditIcon />
            Редагувати
          </button>
        ) : null}
        <button className="button secondary" type="button" onClick={onRefresh}>
          <RefreshIcon />
          Оновити
        </button>
        {authenticated && !isEditing ? (
          <button className="icon-button" type="button" onClick={onLogout} aria-label="Вийти">
            <LogoutIcon />
          </button>
        ) : null}
      </div>
    </header>
  );
}
