<script>
  export let project;
  export let onSave;
  export let onCancel;
  export let busy;
  export let errorMessage;

  let title = project.title || "";
  let description = project.description || "";
  let language = project.language || "";
  let repository_url = project.repository_url || "";
  let image_url = project.image_url || "";
  let demo_url = project.demo_url || "";
  let published = Boolean(project.published);

  let importing = false;
  let message = "";

  function githubPath(link) {
    if (!URL.canParse(link)) return "";

    const url = new URL(link);
    if (url.origin !== "https://github.com" || url.username || url.password) return "";

    // "/navn/projekt" deles i ["", "navn", "projekt"].
    const parts = url.pathname.split("/");
    if (parts[parts.length - 1] === "") parts.pop();
    if (parts.length !== 3 || !parts[1] || !parts[2]) return "";

    const owner = parts[1];
    let repo = parts[2];
    if (repo.endsWith(".git")) repo = repo.slice(0, -4);
    if (!repo || repo === "." || repo === "..") return "";

    return "/api/github/" + owner + "/" + repo;
  }

  async function importProject() {
    const path = githubPath(repository_url);
    if (!path) {
      message = "Brug et link som https://github.com/navn/projekt";
      return;
    }

    importing = true;
    try {
      const response = await fetch(path);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);

      // Behold det, der allerede er skrevet i formularen.
      if (!title) title = data.title;
      if (!description) description = data.description;
      if (!language) language = data.language;
      if (!demo_url) demo_url = data.demo_url;

      message = "Tomme felter er udfyldt, hvor det var muligt. Tjek dem før du gemmer.";
    } catch (error) {
      message = error.message + " Du kan stadig udfylde felterne manuelt.";
    } finally {
      importing = false;
    }
  }

  function submit() {
    onSave({
      title,
      description,
      language,
      repository_url,
      image_url,
      demo_url,
      published,
    });
  }
</script>

<section class="panel project-form">
  <h2>{project.id ? "Rediger projekt" : "Nyt projekt"}</h2>
  <p class="panel-description">Kun titlen er påkrævet. Brug HTTPS til links.</p>
  <form on:submit|preventDefault={submit}>
    <label for="repository">Repository-link</label>
    <input
      id="repository"
      type="url"
      disabled={importing}
      bind:value={repository_url}
      placeholder="https://github.com/…"
    />
    {#if !project.id}
      <button
        class="button secondary"
        type="button"
        disabled={busy || importing}
        on:click={importProject}
      >
        {importing ? "Henter …" : "Importér fra GitHub"}
      </button>
      <p class="panel-description" role="status">
        {message || "Valgfrit. Indsæt et offentligt GitHub-link for at hente oplysninger."}
      </p>
    {/if}
    <label for="title">Projekttitel</label>
    <input id="title" required bind:value={title} />
    <label for="description">Beskrivelse</label>
    <textarea id="description" bind:value={description}></textarea>
    <label for="language">Programmeringssprog</label>
    <input id="language" bind:value={language} />
    <label for="image">Billedlink</label>
    <input id="image" type="url" bind:value={image_url} />
    <label for="demo">Demo-link</label>
    <input id="demo" type="url" bind:value={demo_url} />
    <label class="publish"><input type="checkbox" bind:checked={published} /> Publiceret</label>
    {#if errorMessage}<p class="form-error" role="alert">{errorMessage}</p>{/if}
    <div class="actions">
      <button class="button primary" disabled={busy || importing}>
        {published ? "Gem og publicér" : "Gem kladde"}
      </button>
      <button class="button secondary" type="button" disabled={busy} on:click={onCancel}>Annuller</button>
    </div>
  </form>
</section>
