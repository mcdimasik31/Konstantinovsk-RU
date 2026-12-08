import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { CategoryRow, FilterStrip } from '../../src/CategoryUI';
import { resolveTheme } from '../../src/designTheme';

jest.mock('../../src/Icons', () => ({ Icon: () => null }));

const c = resolveTheme('dark', 'dark');

test('category button triggers its action', () => {
  const action = jest.fn();
  render(<CategoryRow c={c} icon="user" label="Профиль" onPress={action} />);
  fireEvent.press(screen.getByRole('button', { name: 'Профиль' }));
  expect(action).toHaveBeenCalledTimes(1);
});

test('disabled category cannot trigger an action', () => {
  const action = jest.fn();
  render(<CategoryRow c={c} icon="user" label="Профиль" onPress={action} disabled />);
  const button = screen.getByRole('button', { name: 'Профиль' });
  expect(button).toBeDisabled();
  fireEvent.press(button);
  expect(action).not.toHaveBeenCalled();
});

test('filter exposes selection and triggers the other tab', () => {
  const action = jest.fn();
  render(
    <FilterStrip
      c={c}
      items={[
        { key: 'all', label: 'Все', selected: true, onPress: jest.fn() },
        { key: 'new', label: 'Новые', selected: false, onPress: action },
      ]}
    />,
  );
  expect(screen.getByRole('tab', { name: 'Все' })).toBeSelected();
  fireEvent.press(screen.getByRole('tab', { name: 'Новые' }));
  expect(action).toHaveBeenCalledTimes(1);
});
