"use client";

import { Bell, Check, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import AppDialog from "@/components/app-dialog";

export type NotificationPanelItem = {
  id: string;
  title: string;
  message: string;
  type?: string;
  read: boolean;
  createdAt: string;
};

type NotificationsPanelProps = {
  open: boolean;
  notifications: NotificationPanelItem[];
  loading?: boolean;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onRetry?: () => void;
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
};

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function NotificationsPanel({
  open,
  notifications,
  loading = false,
  saving = false,
  error,
  onClose,
  onRetry,
  onMarkRead,
  onMarkAllRead,
}: NotificationsPanelProps) {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const filteredNotifications = useMemo(
    () =>
      filter === "unread"
        ? notifications.filter((notification) => !notification.read)
        : notifications,
    [filter, notifications],
  );

  return (
    <AppDialog
      open={open}
      title="Notifications"
      onClose={onClose}
      className="notifications-panel"
    >
      <div className="notifications-panel__toolbar">
        <div className="notifications-panel__filters" role="tablist" aria-label="Filtrer les notifications">
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            className={filter === "all" ? "is-active" : ""}
            onClick={() => setFilter("all")}
          >
            Toutes
            <span>{notifications.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "unread"}
            className={filter === "unread" ? "is-active" : ""}
            onClick={() => setFilter("unread")}
          >
            Non lues
            <span>{unreadCount}</span>
          </button>
        </div>
        {unreadCount > 0 && onMarkAllRead ? (
          <button
            type="button"
            className="notifications-panel__read-all"
            onClick={onMarkAllRead}
            disabled={saving}
          >
            <Check aria-hidden="true" />
            Tout marquer comme lu
          </button>
        ) : null}
      </div>
      <div className="notifications-panel__body">
        {error ? (
          <div className="notifications-panel__error" role="alert">
            <p>{error}</p>
            {onRetry ? (
              <button type="button" onClick={onRetry} disabled={loading}>
                <RefreshCw aria-hidden="true" />
                Réessayer
              </button>
            ) : null}
          </div>
        ) : null}
        {loading ? (
          <p className="notifications-panel__state" role="status">
            Chargement des notifications…
          </p>
        ) : null}
        {!loading && !error && filteredNotifications.length === 0 ? (
          <div className="notifications-panel__empty">
            <span><Bell aria-hidden="true" /></span>
            <strong>
              {filter === "unread"
                ? "Aucune notification non lue"
                : "Aucune notification"}
            </strong>
            <p>Les nouvelles informations apparaîtront ici.</p>
          </div>
        ) : null}
        {filteredNotifications.length > 0 ? (
          <ul className="notifications-panel__list">
            {filteredNotifications.map((notification) => {
              const date = new Date(notification.createdAt);
              const formattedDate = Number.isNaN(date.getTime())
                ? notification.createdAt
                : dateFormatter.format(date);
              return (
                <li
                  key={notification.id}
                  className={notification.read ? "" : "is-unread"}
                >
                  <span className="notifications-panel__icon">
                    <Bell aria-hidden="true" />
                  </span>
                  <div className="notifications-panel__copy">
                    <div className="notifications-panel__meta">
                      <strong>{notification.title}</strong>
                      <time dateTime={notification.createdAt}>{formattedDate}</time>
                    </div>
                    {notification.type ? (
                      <span className="notifications-panel__type">
                        {notification.type}
                      </span>
                    ) : null}
                    <p>{notification.message}</p>
                    {!notification.read && onMarkRead ? (
                      <button
                        type="button"
                        className="notifications-panel__mark-read"
                        onClick={() => onMarkRead(notification.id)}
                        disabled={saving}
                      >
                        Marquer comme lue
                      </button>
                    ) : null}
                  </div>
                  {!notification.read ? (
                    <span
                      className="notifications-panel__unread-dot"
                      aria-label="Non lue"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </AppDialog>
  );
}
