import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { Users } from '@lucide/vue';
import SidebarNav from './SidebarNav.vue';

const page = { template: '<div />' };

describe('SidebarNav', () => {
  it.each([
    ['/clientes/6', '/clientes'],
    ['/prontuarios/6', '/prontuarios'],
    ['/consultas/3', '/agenda'],
  ])('em %s destaca só %s', async (path, expected) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/consultas/:id', component: page, meta: { section: '/agenda' } },
        { path: '/:any(.*)*', component: page },
      ],
    });
    router.push(path);
    await router.isReady();
    const items = ['/agenda', '/clientes', '/prontuarios'].map((to) => ({ to, label: to, icon: Users, number: '01' }));
    const wrapper = mount(SidebarNav, { props: { items }, global: { plugins: [router] } });

    expect(wrapper.findAll('[aria-current="page"]').map((a) => a.attributes('href'))).toEqual([expected]);
  });
});
