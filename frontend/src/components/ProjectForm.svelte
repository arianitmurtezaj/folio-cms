<script>
  export let project;
  export let onSave;
  export let onCancel;
  export let busy;
  export let errorMessage;

  let title = project.title ?? "";
  let description = project.description ?? "";
  let language = project.language ?? "";
  let repository_url = project.repository_url ?? "";
  let image_url = project.image_url ?? "";
  let demo_url = project.demo_url ?? "";
  let published = Boolean(project.published);

  function submit() {
    onSave({ title, description, language, repository_url, image_url, demo_url, published });
  }
</script>

<section class="panel project-form">
  <h2>{project.id ? "Rediger projekt" : "Nyt projekt"}</h2>
  <p class="panel-description">Kun titlen er påkrævet. Brug HTTPS til links.</p>
  <form on:submit|preventDefault={submit}>
    <label for="repository">Repository-link</label>
    <input id="repository" type="url" bind:value={repository_url} placeholder="https://github.com/…" />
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
      <button class="button primary" disabled={busy}>
        {published ? "Gem og publicér" : "Gem kladde"}
      </button>
      <button class="button secondary" type="button" disabled={busy} on:click={onCancel}>Annuller</button>
    </div>
  </form>
</section>
