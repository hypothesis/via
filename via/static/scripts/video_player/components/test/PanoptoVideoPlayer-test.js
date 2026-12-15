import { mount } from 'enzyme';
import { act } from 'preact/test-utils';

import PanoptoVideoPlayer, { $imports } from '../PanoptoVideoPlayer';

const SERVER_NAME = 'panopto.example.com';
const SESSION_ID = 'c0ffee00-1111-2222-3333-444455556666';
const EMBED_URL = `https://${SERVER_NAME}/Panopto/Pages/Embed.aspx?id=${SESSION_ID}`;

// Capture `setTimeout` so this works if a test installs fake timers.
const globalSetTimeout = setTimeout;

function delay(ms) {
  return new Promise(resolve => globalSetTimeout(resolve, ms));
}

/** Let the `loadPanoptoEmbedApi` promise settle and effects run. */
async function flush() {
  await act(async () => {
    await delay(0);
  });
}

describe('PanoptoVideoPlayer', () => {
  let fakeEmbedApi;
  let fakeEmbedApiConstructor;
  let fakeLoadPanoptoEmbedApi;
  let wrappers;

  const PlayerState = { Ended: 0, Playing: 1, Paused: 2 };

  function createPlayer(props = {}) {
    const wrapper = mount(
      <PanoptoVideoPlayer embedURL={EMBED_URL} {...props} />,
    );
    wrappers.push(wrapper);
    return wrapper;
  }

  /** Mount the player and wait for Panopto's library to "load". */
  async function createLoadedPlayer(props = {}) {
    const wrapper = createPlayer(props);
    await flush();
    wrapper.update();
    return wrapper;
  }

  /** The options the component passed to `new EmbedApi(...)`. */
  function embedApiOptions() {
    return fakeEmbedApiConstructor.args[0][1];
  }

  /** Simulate an event that the embed reports. */
  function emitEvent(name, ...args) {
    embedApiOptions().events[name](...args);
  }

  beforeEach(() => {
    wrappers = [];

    fakeEmbedApi = {
      playVideo: sinon.stub(),
      pauseVideo: sinon.stub(),
      loadVideo: sinon.stub(),
      seekTo: sinon.stub(),
      getCurrentTime: sinon.stub().returns(0),
      getDuration: sinon.stub().returns(100),
      getIsPaused: sinon.stub().returns(true),
      getState: sinon.stub().returns(PlayerState.Paused),
    };

    fakeEmbedApiConstructor = sinon.stub().returns(fakeEmbedApi);
    fakeLoadPanoptoEmbedApi = sinon.stub().resolves(fakeEmbedApiConstructor);

    $imports.$mock({
      '../utils/panopto': {
        loadPanoptoEmbedApi: fakeLoadPanoptoEmbedApi,
        PlayerState,
      },
    });

    sinon.stub(console, 'error');
  });

  afterEach(() => {
    wrappers.forEach(w => w.unmount());
    $imports.$restore();
    console.error.restore();
  });

  it('takes the host and session id apart from the embed URL', async () => {
    await createLoadedPlayer();

    assert.calledWith(
      fakeEmbedApiConstructor,
      'panopto-video-player',
      sinon.match({ serverName: SERVER_NAME, sessionId: SESSION_ID }),
    );
  });

  it('hides Panopto chrome that would compete with the transcript', async () => {
    await createLoadedPlayer();

    assert.deepEqual(embedApiOptions().videoParams, {
      interactivity: 'none',
      showtitle: 'false',
    });
  });

  it('renders the container the library puts its iframe into', () => {
    const wrapper = createPlayer();

    assert.isTrue(wrapper.exists('[data-testid="panopto-container"]'));
  });

  it('loads the video once the embed is ready', async () => {
    await createLoadedPlayer();

    emitEvent('onIframeReady');

    assert.called(fakeEmbedApi.loadVideo);
  });

  it('reports the play time as the video plays', async () => {
    const onTimeChanged = sinon.stub();
    await createLoadedPlayer({ onTimeChanged });
    fakeEmbedApi.getCurrentTime.returns(12.5);

    emitEvent('onStateChange', PlayerState.Playing);

    assert.calledWith(onTimeChanged, 12.5);
  });

  it('reports a missing play time as zero', async () => {
    const onTimeChanged = sinon.stub();
    await createLoadedPlayer({ onTimeChanged });
    fakeEmbedApi.getCurrentTime.returns(undefined);

    emitEvent('onStateChange', PlayerState.Playing);

    assert.calledWith(onTimeChanged, 0);
  });

  [
    { state: PlayerState.Playing, playing: true },
    { state: PlayerState.Paused, playing: false },
    { state: PlayerState.Ended, playing: false },
  ].forEach(({ state, playing }) => {
    it('reports whether the video is playing', async () => {
      const onPlayingChanged = sinon.stub();
      await createLoadedPlayer({ onPlayingChanged });

      emitEvent('onStateChange', state);

      assert.calledWith(onPlayingChanged, playing);
    });
  });

  it('does nothing when the embed reports state and no callbacks are given', async () => {
    await createLoadedPlayer();

    emitEvent('onStateChange', PlayerState.Playing);
  });

  it('plays and pauses the video when the `play` prop changes', async () => {
    const wrapper = await createLoadedPlayer({ play: false });

    wrapper.setProps({ play: true });
    assert.called(fakeEmbedApi.playVideo);

    wrapper.setProps({ play: false });
    assert.called(fakeEmbedApi.pauseVideo);
  });

  it('applies a `play` prop that changed while the library was loading', async () => {
    const wrapper = createPlayer({ play: false });
    wrapper.setProps({ play: true });

    await flush();
    wrapper.update();

    assert.called(fakeEmbedApi.playVideo);
  });

  it('seeks when the `time` prop moves away from the play time', async () => {
    const wrapper = await createLoadedPlayer({ time: 0 });
    fakeEmbedApi.getCurrentTime.returns(10);

    wrapper.setProps({ time: 30 });

    assert.calledWith(fakeEmbedApi.seekTo, 30);
  });

  it('does not seek for a small difference from the play time', async () => {
    const wrapper = await createLoadedPlayer({ time: 0 });
    fakeEmbedApi.getCurrentTime.returns(10);

    wrapper.setProps({ time: 10.5 });

    assert.notCalled(fakeEmbedApi.seekTo);
  });

  it('does not seek before the library has loaded', () => {
    const wrapper = createPlayer();

    wrapper.setProps({ time: 30 });

    assert.notCalled(fakeEmbedApi.seekTo);
  });

  it('does not seek when there is no `time` prop', async () => {
    const wrapper = await createLoadedPlayer();
    fakeEmbedApi.getCurrentTime.returns(10);

    wrapper.setProps({ play: true });

    assert.notCalled(fakeEmbedApi.seekTo);
  });

  it('shows an error when the embed fails', async () => {
    const wrapper = await createLoadedPlayer();

    emitEvent('onError', 'mediaPlayerError');
    wrapper.update();

    assert.isTrue(wrapper.exists('[data-testid="load-error"]'));
  });

  it('shows an error when the embed reports no details', async () => {
    const wrapper = await createLoadedPlayer();

    emitEvent('onError', '');
    wrapper.update();

    assert.isTrue(wrapper.exists('[data-testid="load-error"]'));
  });

  it('tells the user to sign in when Panopto asks them to', async () => {
    const wrapper = await createLoadedPlayer();

    emitEvent('onLoginShown');
    wrapper.update();

    assert.isTrue(wrapper.exists('[data-testid="login-error"]'));
    assert.isFalse(wrapper.exists('[data-testid="load-error"]'));
  });

  it('shows an error when the library fails to load', async () => {
    fakeLoadPanoptoEmbedApi.rejects(new Error('offline'));

    const wrapper = await createLoadedPlayer();

    assert.isTrue(wrapper.exists('[data-testid="load-error"]'));
    assert.called(console.error);
  });

  it('does not build a player if it unmounts while the library loads', async () => {
    const wrapper = createPlayer();
    wrapper.unmount();
    wrappers = [];

    await flush();

    assert.notCalled(fakeEmbedApiConstructor);
  });
});
