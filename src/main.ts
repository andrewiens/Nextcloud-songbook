// SPDX-License-Identifier: AGPL-3.0-or-later
import { createApp } from 'vue'
import App from './App.vue'
import PublicSetlistApp from './components/PublicSetlistApp.vue'
import './style.css'

const element = document.getElementById('songbook-app')
if (element?.dataset.shareToken) createApp(PublicSetlistApp, { token: element.dataset.shareToken }).mount(element)
else createApp(App).mount('#songbook-app')
