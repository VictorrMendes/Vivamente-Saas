<script lang="ts">
import type { Avatar } from '@vivamente/design/avatar';
import type { ServiceModality } from '@/types/service';

export interface PreviewProfessional {
  slug: string;
  fullName: string;
  bio: string;
  photoUrl: string;
  avatar: Avatar | null;
  registration: string;
  specialties: { id: number; name: string }[];
  services: { id: number; name: string; description: string; modality: ServiceModality }[];
}
</script>

<script setup lang="ts">
// Cópia em Vue do perfil público da Loja (components/professional-storefront.tsx, professional-portrait.tsx,
// letter.tsx e layout/header.tsx). Os estilos são lidos da própria Loja (lojaStyles.ts); só a marcação é
// repetida, e LojaPreview.test.ts falha se a Loja ganhar um bloco ou mudar um texto fixo.
// Os links ficam sem href: a prévia não navega.
// O template tem uma raiz só, sem comentário antes: com um fragmento, o Vue falha ao desmontar de dentro do iframe.
import { computed, ref, watch } from 'vue';
import { ArrowUpRight, Menu } from '@lucide/vue';
import { avatarDrawing, chairMarkup, closedBookMarkup } from '@vivamente/design/avatar';

const props = defineProps<{ professional: PreviewProfessional }>();

const modalityLabels: Record<ServiceModality, string> = { ONLINE: 'Online', IN_PERSON: 'Presencial', BOTH: 'Online ou presencial' };
const questions: [string, string][] = [
  ['Preciso saber qual atendimento escolher?', 'Não. Você pode enviar uma solicitação sem escolher um serviço ou horário. Conte brevemente o que procura e converse com o profissional sobre as possibilidades.'],
  ['A solicitação já confirma minha consulta?', 'Ainda não. O formulário inicia o contato. A consulta só fica confirmada depois que você e o profissional combinam os detalhes.'],
  ['Como conhecer os detalhes do atendimento?', 'Explore a apresentação e a modalidade de cada atendimento. Para tirar outras dúvidas e combinar os detalhes, converse diretamente com o profissional antes de confirmar.'],
];
const sections = ['Apresentação', 'Atendimentos', 'Dúvidas', 'Como começar'];
// [assento, sombra] da poltrona vazia: varia pelo nome, como na Loja.
const chairs: [string, string][] = [['#8a8a4f', '#73723d'], ['#a96244', '#8d4e36'], ['#5c6e43', '#4a5a34'], ['#c3a77b', '#aa8e64']];

const drawing = computed(() => avatarDrawing(props.professional.avatar));
const emptyChair = computed(() => chairMarkup(...chairs[props.professional.fullName.length % chairs.length]!) + closedBookMarkup);
const stampChair = chairMarkup('#a96244', '#8d4e36');
const initials = computed(() =>
  props.professional.fullName.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join(''),
);

const photoFailed = ref(false);
watch(() => props.professional.photoUrl, () => (photoFailed.value = false));
</script>

<template>
  <div>
    <header class="site-header">
      <div class="landing-container header-inner">
        <a class="brand-link">
          <span class="brand">
            <span class="brand-symbol" aria-hidden="true"><span /><span /></span>
            <span class="brand-name">vivamente<span aria-hidden="true">.</span></span>
          </span>
        </a>
        <nav class="desktop-navigation"><a>Sobre o profissional</a><a>Atendimentos</a><a>A VivaMente</a></nav>
        <a class="header-cta">Entrar em contato <ArrowUpRight :size="16" aria-hidden="true" /></a>
        <span class="mobile-menu-button" aria-hidden="true"><Menu :size="24" /></span>
      </div>
    </header>

    <main>
      <div class="professional-landing">
        <div class="storefront">
          <section class="mesa top">
            <div class="landing-container topGrid">
              <div class="portrait">
                <div class="professional-portrait">
                  <img v-if="professional.photoUrl && !photoFailed" :src="professional.photoUrl" :alt="professional.fullName" width="480" height="600" @error="photoFailed = true" />
                  <svg v-else-if="drawing" viewBox="0 0 384 480" preserveAspectRatio="xMidYMax meet" role="img" :aria-label="`Ilustração de ${professional.fullName} na poltrona, com um caderno`" v-html="drawing.markup" />
                  <div v-else class="portrait-placeholder">
                    <span aria-hidden="true">{{ initials }}</span>
                    <svg viewBox="36 196 312 276" aria-hidden="true" v-html="emptyChair" />
                  </div>
                </div>
              </div>
              <div class="info">
                <h1>{{ professional.fullName }}</h1>
                <p v-if="professional.registration" class="registration">{{ professional.registration }}</p>
                <ul v-if="professional.specialties.length" class="tags" aria-label="Áreas de atuação">
                  <li v-for="specialty in professional.specialties" :key="specialty.id">{{ specialty.name }}</li>
                </ul>
                <a class="landing-button">Quero conversar <ArrowUpRight :size="18" aria-hidden="true" /></a>
              </div>
              <a class="envelope">
                <span class="selo stamp" aria-hidden="true"><svg viewBox="36 196 312 276" v-html="stampChair" /></span>
                <svg class="postmark" viewBox="0 0 110 50" aria-hidden="true">
                  <circle cx="24" cy="25" r="22" /><circle cx="24" cy="25" r="15" /><path d="M50 14q10-8 20 0t20 0t18 0M50 26q10-8 20 0t20 0t18 0M50 38q10-8 20 0t20 0t18 0" />
                </svg>
                <span class="address"><span>Para</span><b>{{ professional.fullName }}</b><span>Escrever uma mensagem →</span></span>
              </a>
            </div>
          </section>

          <div class="mesa mesa-funda">
            <div class="landing-container body">
              <div class="papel sheet">
                <nav class="index"><a v-for="section in sections" :key="section">{{ section }}</a></nav>

                <section class="section-anchor">
                  <h2>Apresentação</h2>
                  <p class="bio">{{ professional.bio || 'Conheça o trabalho deste profissional em uma primeira conversa. Tire suas dúvidas sobre os atendimentos e as possibilidades de cuidado.' }}</p>
                </section>

                <section class="section-anchor">
                  <h2>Atendimentos</h2>
                  <ul v-if="professional.services.length" class="services">
                    <li v-for="service in professional.services" :key="service.id">
                      <span class="modality">{{ modalityLabels[service.modality] }}</span>
                      <h3>{{ service.name }}</h3>
                      <p v-if="service.description">{{ service.description }}</p>
                      <a>Quero saber mais <ArrowUpRight :size="16" aria-hidden="true" /></a>
                    </li>
                  </ul>
                  <div v-else class="emptyServices">
                    <p>Os atendimentos ainda não foram publicados. Você pode conversar com o profissional para conhecer as possibilidades.</p>
                    <a class="landing-text-link">Pedir informações <ArrowUpRight :size="17" aria-hidden="true" /></a>
                  </div>
                </section>

                <section class="section-anchor">
                  <h2>Dúvidas</h2>
                  <div class="faq-list">
                    <details v-for="[question, answer] in questions" :key="question">
                      <summary>{{ question }}<span class="faq-indicator" aria-hidden="true">+</span></summary>
                      <p>{{ answer }}</p>
                    </details>
                  </div>
                </section>
              </div>

              <aside class="section-anchor note">
                <h2>Como começar</h2>
                <ol>
                  <li><b>Conte o que procura.</b> Envie uma solicitação. Serviço e horário de preferência são opcionais.</li>
                  <li><b>Converse com o profissional.</b> Alinhe modalidade, disponibilidade e suas dúvidas sobre o atendimento.</li>
                  <li><b>Combinem o encontro.</b> A consulta fica confirmada quando os detalhes forem acordados entre vocês.</li>
                </ol>
                <a class="landing-button">Solicitar atendimento <ArrowUpRight :size="18" aria-hidden="true" /></a>
                <p>Enviar uma solicitação não confirma uma consulta.</p>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
