import React, {
  useEffect,
  useState
} from "react";

import {
  useNavigate,
  useParams,
  useSearchParams
} from "react-router-dom";

// Each CMS section has its own address (/admin/<section>), so refresh, Back/Forward and
// bookmarks work. /admin is the overview.
const SECTIONS = [
  "overview",
  "editorial",
  "in-review",
  "magazine",
  "media",
  "leaderboard",
  "leads",
  "partners",
  "ads",
  "models",
  "comments",
  "prizes",
  "users",
  "settings"
];

import api from "../services/api";

import EditorialCMS
  from "./EditorialCMS.jsx";

import UserManagement
  from "../components/editorial/UserManagement.jsx";

import AdminMedia
  from "../components/editorial/AdminMedia.jsx";

import MagazineManagement
  from "../components/editorial/MagazineManagement.jsx";

import ReaderList
  from "../components/editorial/ReaderList.jsx";

import SubscriberList
  from "../components/editorial/SubscriberList.jsx";

import LeadsAdmin
  from "../components/editorial/LeadsAdmin.jsx";
import ModelsAdmin
  from "../components/editorial/ModelsAdmin.jsx";
import CommentsAdmin
  from "../components/editorial/CommentsAdmin.jsx";
import PrizesAdmin
  from "../components/editorial/PrizesAdmin.jsx";
import AdsReadiness
  from "../components/editorial/AdsReadiness.jsx";
import PartnersAdmin
  from "../components/editorial/PartnersAdmin.jsx";

import LeaderboardAdmin
  from "../components/editorial/LeaderboardAdmin.jsx";

import InReviewArticles
  from "../pages/InReviewArticle";

export default function AdminDashboard() {

  const navigate = useNavigate();

  const [user, setUser] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const { section } = useParams();

  // Users has two tabs; ?tab=readers keeps the choice on refresh and in bookmarks
  const [searchParams, setSearchParams] = useSearchParams();
  const usersTab = ["readers", "subscribers"].includes(searchParams.get("tab")) ? searchParams.get("tab") : "staff";

  const activeTab =
    SECTIONS.includes(section)
      ? section
      : "overview";


  // ==================================================
  // CHECK ADMIN ACCESS
  // ==================================================

  useEffect(() => {

    async function checkAccess() {

      const token =
        localStorage.getItem("token");

      if (!token) {

        navigate(
          "/editorial/login",
          {
            replace: true
          }
        );

        return;
      }


      try {

        const response =
          await api.get(
            "/auth/me"
          );

        const currentUser =
          response.data?.user;


        if (!currentUser) {

          throw new Error(
            "User information unavailable."
          );

        }


        /*
         * ADMIN and EDITOR are allowed
         * into the administration area.
         */

        if (
          currentUser.role !== "ADMIN" &&
          currentUser.role !== "EDITOR"
        ) {

          navigate(
            "/editorial",
            {
              replace: true
            }
          );

          return;

        }


        setUser(
          currentUser
        );

      } catch (error) {

        console.error(
          "Admin access error:",
          error
        );


        localStorage.removeItem(
          "token"
        );

        localStorage.removeItem(
          "editorialUser"
        );


        navigate(
          "/editorial/login",
          {
            replace: true
          }
        );

      } finally {

        setLoading(false);

      }

    }


    checkAccess();

  }, [navigate]);


  // ==================================================
  // LOGOUT
  // ==================================================

  function logout() {

    localStorage.removeItem(
      "token"
    );

    localStorage.removeItem(
      "editorialUser"
    );


    navigate(
      "/editorial/login",
      {
        replace: true
      }
    );

  }


  // ==================================================
  // TAB NAVIGATION
  // ==================================================

  function selectTab(tab) {
    navigate(
      tab === "overview"
        ? "/admin"
        : `/admin/${tab}`
    );
    window.scrollTo({ top: 0 });
  }



  // ==================================================
  // CONTENT
  // ==================================================

  function renderContent() {

    switch (
      activeTab
    ) {


      // ==============================================
      // OVERVIEW
      // ==============================================

      case "overview":

        return (

          <section
            className="impilo-admin-overview"
          >

            <header
              className="impilo-admin-section-header"
            >

              <span>
                IMPILO ADMINISTRATION
              </span>

              <h2>
                Welcome
                {user?.displayName
                  ? `, ${user.displayName}`
                  : ""}
              </h2>

              <p>
                Manage the IMPILO digital
                publishing platform from
                one administration workspace.
              </p>

            </header>


            <div
              className="impilo-admin-overview-grid"
            >


              {/* EDITORIAL */}

              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() =>
                  selectTab(
                    "editorial"
                  )
                }
              >

                <span>
                  EDITORIAL
                </span>

                <strong>
                  Articles
                </strong>

                <p>
                  Create, edit and manage
                  editorial content.
                </p>

              </button>


              {/* MAGAZINE */}

              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() =>
                  selectTab(
                    "magazine"
                  )
                }
              >

                <span>
                  MAGAZINE
                </span>

                <strong>
                  Magazine
                </strong>

                <p>
                  Manage magazine issues,
                  pages and publishing.
                </p>

              </button>


              {/* MEDIA */}

              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() =>
                  selectTab(
                    "media"
                  )
                }
              >

                <span>
                  MEDIA
                </span>

                <strong>
                  Media
                </strong>

                <p>
                  Manage images, videos
                  and media assets.
                </p>

              </button>


              {/* LEADS */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("leads")}
              >
                <span>BUSINESS</span>
                <strong>Leads</strong>
                <p>
                  Messages from the contact form:
                  advertising, coverage and talent.
                </p>
              </button>

              {/* PARTNERS */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("partners")}
              >
                <span>RELATIONSHIPS</span>
                <strong>Partners</strong>
                <p>
                  Advertisers, collaborators and venues,
                  with what each side promised.
                </p>
              </button>

              {/* ADS READINESS */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("ads")}
              >
                <span>BUSINESS</span>
                <strong>Ads readiness</strong>
                <p>
                  Check the magazine the way Google AdSense
                  does, and see what to fix.
                </p>
              </button>

              {/* PRIZES */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("prizes")}
              >
                <span>PLAY</span>
                <strong>Prizes</strong>
                <p>
                  Airtime for top players and readers:
                  pick winners and send payouts.
                </p>
              </button>

              {/* COMMENTS */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("comments")}
              >
                <span>READERS</span>
                <strong>Comments</strong>
                <p>
                  Approve readers' comments and pick
                  the best for the Readers' Digest.
                </p>
              </button>

              {/* MODELS */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("models")}
              >
                <span>TALENT</span>
                <strong>Models</strong>
                <p>
                  Model profiles. Publish one and it
                  shows on co.impilomag.co.za.
                </p>
              </button>

              {/* LEADERBOARD */}
              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() => selectTab("leaderboard")}
              >
                <span>READERS</span>
                <strong>Leaderboard</strong>
                <p>
                  Game scores and quiz points,
                  and removing bad scores.
                </p>
              </button>

              {/* USERS */}

              <button
                type="button"
                className="impilo-admin-overview-card"
                onClick={() =>
                  selectTab(
                    "users"
                  )
                }
              >

                <span>
                  MANAGEMENT
                </span>

                <strong>
                  Users
                </strong>

                <p>
                  Manage accounts and
                  editorial permissions.
                </p>

              </button>

            </div>

          </section>

        );


      // ==============================================
      // EDITORIAL
      // ==============================================

      case "editorial":

        return (

          <section
            className="impilo-admin-module"
          >

            <div
              className="impilo-admin-module-header"
            >

              <div>

                <span>
                  EDITORIAL
                </span>

                <h2>
                  Articles
                </h2>

              </div>


              <button
                type="button"
                className="impilo-admin-back-module"
                onClick={() =>
                  selectTab(
                    "overview"
                  )
                }
              >
                ← Overview
              </button>

            </div>


            <EditorialCMS
              onOpenInReview={() =>
                selectTab(
                  "in-review"
                )
              }
            />

          </section>

        );


      // ==============================================
      // IN REVIEW
      // ==============================================

      case "in-review":

        return (

          <section
            className="impilo-admin-module"
          >

            <div
              className="impilo-admin-module-header"
            >

              <div>

                <span>
                  EDITORIAL
                </span>

                <h2>
                  In Review
                </h2>

              </div>


              <button
                type="button"
                className="impilo-admin-back-module"
                onClick={() =>
                  selectTab(
                    "editorial"
                  )
                }
              >
                ← Articles
              </button>

            </div>


            <InReviewArticles />

          </section>

        );


      // ==============================================
      // MAGAZINE
      // ==============================================

      case "magazine":

        return (

          <section
            className="impilo-admin-module"
          >

            <div
              className="impilo-admin-module-header"
            >

              <div>

                <span>
                  IMPILO MAGAZINE
                </span>

                <h2>
                  Magazine Management
                </h2>

              </div>


              <button
                type="button"
                className="impilo-admin-back-module"
                onClick={() =>
                  selectTab(
                    "overview"
                  )
                }
              >
                ← Overview
              </button>

            </div>


            <MagazineManagement />

          </section>

        );


      // ==============================================
      // MEDIA
      // ==============================================

      case "media":

        return (

          <section
            className="impilo-admin-module"
          >

            <div
              className="impilo-admin-module-header"
            >

              <div>

                <span>
                  IMPILO MEDIA
                </span>

                <h2>
                  Media Management
                </h2>

              </div>


              <button
                type="button"
                className="impilo-admin-back-module"
                onClick={() =>
                  selectTab(
                    "overview"
                  )
                }
              >
                ← Overview
              </button>

            </div>


            <AdminMedia />

          </section>

        );


      // ==============================================
      // USERS
      // ==============================================

      case "leads":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>CONTACT FORM</span>
                <h2>Leads</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <LeadsAdmin
              onOpenPartner={(id) => {
                navigate(`/admin/partners?open=${encodeURIComponent(id)}`);
                window.scrollTo({ top: 0 });
              }}
            />
          </section>
        );

      case "partners":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>RELATIONSHIPS</span>
                <h2>Partners</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <PartnersAdmin key={searchParams.get("open") || "list"} focusId={searchParams.get("open")} />
          </section>
        );

      case "ads":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>GOOGLE ADSENSE</span>
                <h2>Ads readiness</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <AdsReadiness />
          </section>
        );

      case "prizes":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>IMPILO PLAY</span>
                <h2>Prizes</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <PrizesAdmin />
          </section>
        );

      case "comments":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>READERS' DIGEST</span>
                <h2>Comments</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <CommentsAdmin />
          </section>
        );

      case "models":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>TALENT</span>
                <h2>Models</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <ModelsAdmin />
          </section>
        );

      case "leaderboard":
        return (
          <section className="impilo-admin-module">
            <div className="impilo-admin-module-header">
              <div>
                <span>READERS &amp; GAMES</span>
                <h2>Leaderboard</h2>
              </div>
              <button type="button" className="impilo-admin-back-module" onClick={() => selectTab("overview")}>
                ← Overview
              </button>
            </div>
            <LeaderboardAdmin role={user?.role} />
          </section>
        );

      case "users":

        return (

          <section
            className="impilo-admin-module"
          >

            <div
              className="impilo-admin-module-header"
            >

              <div>

                <span>
                  USER MANAGEMENT
                </span>

                <h2>
                  Users
                </h2>

              </div>


              <button
                type="button"
                className="impilo-admin-back-module"
                onClick={() =>
                  selectTab(
                    "overview"
                  )
                }
              >
                ← Overview
              </button>

            </div>


            {/* two kinds of account: staff who sign in to the CMS, and the magazine's anonymous readers */}
            <div className="impilo-cms-filters impilo-users-tabs" role="tablist" aria-label="Users">
              <button
                type="button"
                role="tab"
                aria-selected={usersTab === "staff"}
                className={usersTab === "staff" ? "is-active" : ""}
                onClick={() => setSearchParams({}, { replace: true })}
              >
                Staff
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={usersTab === "readers"}
                className={usersTab === "readers" ? "is-active" : ""}
                onClick={() => setSearchParams({ tab: "readers" }, { replace: true })}
              >
                Readers
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={usersTab === "subscribers"}
                className={usersTab === "subscribers" ? "is-active" : ""}
                onClick={() => setSearchParams({ tab: "subscribers" }, { replace: true })}
              >
                Subscribers
              </button>
            </div>
            {usersTab === "readers" ? <ReaderList /> : usersTab === "subscribers" ? <SubscriberList /> : <UserManagement />}

          </section>

        );


      // ==============================================
      // SETTINGS
      // ==============================================

      case "settings":

        return (

          <section
            className="impilo-admin-module"
          >

            <div
              className="impilo-admin-module-header"
            >

              <div>

                <span>
                  IMPILO SYSTEM
                </span>

                <h2>
                  Settings
                </h2>

              </div>


              <button
                type="button"
                className="impilo-admin-back-module"
                onClick={() =>
                  selectTab(
                    "overview"
                  )
                }
              >
                ← Overview
              </button>

            </div>


            <div
              className="impilo-admin-placeholder"
            >

              <h3>
                System Settings
              </h3>

              <p>
                System settings will be
                connected here.
              </p>

            </div>

          </section>

        );


      // ==============================================
      // DEFAULT
      // ==============================================

      default:

        return null;

    }

  }


  // ==================================================
  // LOADING
  // ==================================================

  if (loading) {

    return (

      <main
        className="impilo-admin-loading"
      >

        <div>

          <span>
            IMPILO
          </span>

          <p>
            Loading administration...
          </p>

        </div>

      </main>

    );

  }


  // ==================================================
  // DASHBOARD
  // ==================================================

  return (

    <main
      className="impilo-admin-dashboard"
    >


      {/* ============================================
          SIDEBAR
      ============================================ */}

      <aside
        className="impilo-admin-sidebar"
      >


        {/* BRAND */}

        <div
          className="impilo-admin-brand"
        >

          <strong>
            IMPILO
          </strong>

          <span>
            ADMIN
          </span>

        </div>


        {/* NAVIGATION */}

        <nav
          className="impilo-admin-nav"
        >


          {/* OVERVIEW */}

          <button
            type="button"
            className={
              activeTab === "overview"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "overview"
              )
            }
          >

            <span>
              Overview
            </span>

          </button>


          {/* EDITORIAL */}

          <button
            type="button"
            className={
              activeTab === "editorial"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "editorial"
              )
            }
          >

            <span>
              Editorial
            </span>

          </button>


          {/* IN REVIEW */}

          <button
            type="button"
            className={
              activeTab === "in-review"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "in-review"
              )
            }
          >

            <span>
              In Review
            </span>

          </button>


          {/* MAGAZINE */}

          <button
            type="button"
            className={
              activeTab === "magazine"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "magazine"
              )
            }
          >

            <span>
              Magazine
            </span>

          </button>


          {/* MEDIA */}

          <button
            type="button"
            className={
              activeTab === "media"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "media"
              )
            }
          >

            <span>
              Media
            </span>

          </button>


          {/* LEADS */}
          <button
            type="button"
            className={activeTab === "leads" ? "active" : ""}
            onClick={() => selectTab("leads")}
          >
            <span>Leads</span>
          </button>

          {/* PARTNERS */}
          <button
            type="button"
            className={activeTab === "partners" ? "active" : ""}
            onClick={() => selectTab("partners")}
          >
            <span>Partners</span>
          </button>

          {/* ADS READINESS */}
          <button
            type="button"
            className={activeTab === "ads" ? "active" : ""}
            onClick={() => selectTab("ads")}
          >
            <span>Ads readiness</span>
          </button>

          {/* PRIZES */}
          <button
            type="button"
            className={activeTab === "prizes" ? "active" : ""}
            onClick={() => selectTab("prizes")}
          >
            <span>Prizes</span>
          </button>

          {/* COMMENTS */}
          <button
            type="button"
            className={activeTab === "comments" ? "active" : ""}
            onClick={() => selectTab("comments")}
          >
            <span>Comments</span>
          </button>

          {/* MODELS */}
          <button
            type="button"
            className={activeTab === "models" ? "active" : ""}
            onClick={() => selectTab("models")}
          >
            <span>Models</span>
          </button>

          {/* LEADERBOARD */}
          <button
            type="button"
            className={activeTab === "leaderboard" ? "active" : ""}
            onClick={() => selectTab("leaderboard")}
          >
            <span>Leaderboard</span>
          </button>

          {/* USERS */}

          <button
            type="button"
            className={
              activeTab === "users"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "users"
              )
            }
          >

            <span>
              Users
            </span>

          </button>


          {/* SETTINGS */}

          <button
            type="button"
            className={
              activeTab === "settings"
                ? "active"
                : ""
            }
            onClick={() =>
              selectTab(
                "settings"
              )
            }
          >

            <span>
              Settings
            </span>

          </button>

        </nav>


        {/* ==========================================
            SIDEBAR USER
        ========================================== */}

        <div
          className="impilo-admin-sidebar-bottom"
        >

          {user && (

            <div
              className="impilo-admin-user"
            >

              <strong>
                {user.displayName ||
                  user.username}
              </strong>

              <span>
                {user.role}
              </span>

            </div>

          )}


          <button
            type="button"
            className="impilo-admin-logout"
            onClick={
              logout
            }
          >
            Sign Out
          </button>

        </div>

      </aside>


      {/* ============================================
          MAIN AREA
      ============================================ */}

      <section
        className="impilo-admin-main"
      >


        {/* HEADER */}

        <header
          className="impilo-admin-header"
        >

          <div>

            <span>
              IMPILO DIGITAL MEDIA
            </span>

            <h1>
              Administration
            </h1>

          </div>


          <div
            className="impilo-admin-current-user"
          >

            <span>
              {user?.displayName ||
                user?.username}
            </span>

            <strong>
              {user?.role}
            </strong>

          </div>

        </header>


        {/* CONTENT */}

        <div
          className="impilo-admin-content"
        >

          {renderContent()}

        </div>

      </section>

    </main>

  );

}