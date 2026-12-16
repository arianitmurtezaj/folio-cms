<script>
  import { Link } from "svelte-routing";
  export let project;
  export let admin = false;
  let imageFailed = false;
  $: image = project.image_url;
  $: if (image) imageFailed = false;
</script>

<article class="project-card">
  {#if image && !imageFailed}
    <img class="cover" draggable="false" src={image} alt="" referrerpolicy="no-referrer" on:error={() => imageFailed = true} />
  {:else}
    <div class="cover placeholder" aria-hidden="true">&lt;/&gt;</div>
  {/if}
  <div class="project-card-top">
    <span class="project-label">{project.language || "Projekt"}</span>
    {#if admin}
      <span class="role-badge" class:draft={!project.published}>
        {project.published ? "Publiceret" : "Kladde"}
      </span>
    {/if}
  </div>
  <h3>{project.title}</h3>
  <p>{project.description}</p>
  {#if admin}
    <slot />
  {:else}
    <Link class="details-link" to={"/projects/" + project.id}>Se projekt →</Link>
  {/if}
</article>
