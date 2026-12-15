import { loadPanoptoEmbedApi } from '../panopto';

describe('loadPanoptoEmbedApi', () => {
  afterEach(() => {
    delete window.EmbedApi;
  });

  /** A URL that loads as a script but defines nothing. */
  function emptyScriptURL() {
    return URL.createObjectURL(
      new Blob([], { type: 'text/javascript' }),
    ).toString();
  }

  /** Stand in for the script defining its global. */
  function definePanoptoEmbedApi() {
    window.EmbedApi = sinon.stub();
    return window.EmbedApi;
  }

  it('adds the Panopto Embed API script to the page', async () => {
    const embedApi = loadPanoptoEmbedApi(emptyScriptURL());

    // Simulate the script setting `window.EmbedApi`.
    definePanoptoEmbedApi();

    assert.equal(await embedApi, window.EmbedApi);
  });

  it('returns immediately if the API is already loaded', async () => {
    definePanoptoEmbedApi();

    assert.equal(await loadPanoptoEmbedApi(emptyScriptURL()), window.EmbedApi);
  });

  it('rejects if the script loads without defining the API', async () => {
    let error;
    try {
      await loadPanoptoEmbedApi(emptyScriptURL());
    } catch (err) {
      error = err;
    }

    assert.instanceOf(error, Error);
    assert.equal(error.message, 'Panopto Embed API did not load');
  });

  it('rejects if the script fails to load', async () => {
    let error;
    try {
      await loadPanoptoEmbedApi('https://nonexistent.invalid/embedapi.js');
    } catch (err) {
      error = err;
    }

    assert.instanceOf(error, Error);
    assert.equal(error.message, 'Panopto Embed API failed to load');
  });
});
