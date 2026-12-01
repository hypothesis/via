import { mount } from 'enzyme';

import TranscriptUnavailable from '../TranscriptUnavailable';

describe('TranscriptUnavailable', () => {
  it('tells the user to use Page Notes', () => {
    const wrapper = mount(<TranscriptUnavailable />);
    assert.include(wrapper.text(), 'This video has no transcript');
    assert.include(wrapper.text(), 'Page Notes');
  });
});
