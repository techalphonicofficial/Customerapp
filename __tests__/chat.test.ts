import { DEFAULT_APP_CONFIG, useAppConfigStore } from '../src/store';
import { findAnswer, useChatStore } from '../src/store/useChatStore';

const answer = (question: string) => {
  const found = findAnswer(question, DEFAULT_APP_CONFIG);
  return found === 'next_trip' ? found : found.text;
};
const actions = (question: string) => {
  const found = findAnswer(question, DEFAULT_APP_CONFIG);
  return found === 'next_trip' ? [] : found.actions.map(item => item.type);
};

test.each([
  ['When is my next trip?', /^next_trip$/],
  ['How do I book a ride?', /slide to book/],
  ['How do I book my ride to Niagara?', /Niagara|next_trip/],
  ['What does a ride cost?', /price of each vehicle/],
  ['Can I cancel my trip?', /My Journeys/],
  ['My flight is delayed', /call the office/],
  ['How does airport pickup work?', /\$65/],
  ['Where is my driver?', /call the office/],
  ['Can I pay by card?', /pay by cash\./],
  ['I need a baby seat', /\$15/],
  ['Please change my pickup time', /office can change/],
  ['How early must I book?', /3 hours/],
  ['hello', /Hello/],
  ['what is the weather', /do not have an answer/],
])('%s', (question, expected) => {
  expect(answer(question)).toMatch(expected);
});

test('an unknown question leads to a person', () => {
  expect(actions('asdfgh')).toEqual(['call', 'email']);
});

test('signing out drops an answer that is on its way', async () => {
  useAppConfigStore.setState({ config: DEFAULT_APP_CONFIG });
  const asking = useChatStore.getState().ask('hello');
  expect(useChatStore.getState().messages).toHaveLength(1);
  useChatStore.getState().clear();
  await asking;
  expect(useChatStore.getState().messages).toHaveLength(0);
});
