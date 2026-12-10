import * as Contacts from 'expo-contacts/legacy';
import { api } from './api';
import type { SuggestedPerson } from './onboardingTypes';

export async function findOnboardingContacts(): Promise<SuggestedPerson[]> {
  const permission = await Contacts.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Contacts access was not allowed. You can enable it in your phone settings or continue with suggestions.');
  const numbers = new Set<string>();
  let offset = 0;
  while (true) {
    const page = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers], pageSize: 200, pageOffset: offset });
    for (const contact of page.data) for (const phone of contact.phoneNumbers || []) {
      const number = phone.number?.trim();
      if (number && number.length <= 40) numbers.add(number);
    }
    if (!page.hasNextPage || !page.data.length) break;
    offset += page.data.length;
  }
  const phones = [...numbers], matches = new Map<string, SuggestedPerson>();
  for (let start = 0; start < phones.length; start += 500) {
    const result = await api.matchOnboardingContacts(phones.slice(start, start + 500));
    for (const person of result.suggestions) matches.set(String(person.id || person._id), person);
  }
  return [...matches.values()];
}
