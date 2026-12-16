<script>
  import { onMount } from "svelte";
  import { Router, Route, Link } from "svelte-routing";
  import Home from "./pages/Home.svelte";
  import ProjectDetails from "./pages/ProjectDetails.svelte";
  import Login from "./pages/Login.svelte";
  import Admin from "./pages/Admin.svelte";
  import Notification from "./components/Notification.svelte";

  let user = null;
  let notification = null;
  let notificationTimer;

  function updateUser(value) {
    user = value;
  }

  function showToast(message, type = "success") {
    notification = { message, type };
    clearTimeout(notificationTimer);
    notificationTimer = setTimeout(() => {
      notification = null;
    }, 5000);
  }

  onMount(async () => {
    try {
      const response = await fetch("/api/auth/me");
      if (response.ok) user = await response.json();
    } catch (error) {
      showToast("Forbindelsen til serveren kunne ikke oprettes.", "error");
    }
  });
</script>

<Router>
  <div class="app-shell">
    <header class="site-header">
      <Link to="/" class="brand" aria-label="FolioCMS — forside">
        <span class="brand-mark" aria-hidden="true">F</span>
        <span>Folio<span class="brand-cms">CMS</span></span>
      </Link>
      <nav aria-label="Hovednavigation">
        <Link to="/" class="nav-link">Projekter</Link>
        <Link to={user ? "/admin" : "/login"} class="nav-admin">
          {user ? "Administration" : "Admin-login"}
        </Link>
      </nav>
    </header>

    <main id="main-content">
      <Route path="/">
        <Home />
      </Route>
      <Route path="/projects/:id" let:params>
        {#key params.id}<ProjectDetails id={params.id} />{/key}
      </Route>
      <Route path="/login">
        <Login {showToast} onUserChange={updateUser} />
      </Route>
      <Route path="/admin">
        <Admin {showToast} onUserChange={updateUser} />
      </Route>
    </main>

    <footer class="site-footer">
      <span>FolioCMS</span>
      <span>Personligt portfolio</span>
    </footer>
  </div>
</Router>

{#if notification}
  <Notification message={notification.message} type={notification.type} />
{/if}
