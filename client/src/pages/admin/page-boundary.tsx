import { Link, Outlet, useNavigation, useOutletContext, useRevalidator } from "react-router";
import { toApiError } from "~/services/admin";
import { Button, PageHeader, buttonClass } from "~/components/admin/ui";
import { useAdminI18n } from "~/components/admin/i18n";
import { errorTextOf } from "~/components/admin/form-errors";
import { isChunkError, reloadOnce } from "~/app/failure";

/** Sits between the admin shell and its pages: a page that fails keeps the menu, and can be tried again (D-079). */
export default function PageBoundary() {
  return <Outlet context={useOutletContext()} />;
}

export function ErrorBoundary({ error }: { error: unknown }) {
  const { t } = useAdminI18n();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  // A screen's code gone after a deploy: one reload fetches the new build (audit E11).
  if (isChunkError(error) && typeof window !== "undefined" && reloadOnce()) return null;
  const e = toApiError(error);
  const forbidden = e.status === 403;
  // Trying again cannot help when the page is refused or does not exist.
  const final = forbidden || e.status === 404;
  return (
    <div role="alert">
      <PageHeader title={t(forbidden ? "shell.forbiddenTitle" : "shell.errorTitle")} description={forbidden ? t("shell.forbiddenBody") : errorTextOf(e)} />
      {final ? (
        <Link to="/admin" className={buttonClass("secondary")}>{t("shell.back")}</Link>
      ) : (
        <Button variant="primary" busy={revalidator.state === "loading" || navigation.state === "loading"} onClick={() => void revalidator.revalidate()}>{t("common.retry")}</Button>
      )}
    </div>
  );
}
