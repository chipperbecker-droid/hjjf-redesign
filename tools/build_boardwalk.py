#!/usr/bin/env python3
"""Builds boardwalk/index.html, the alternative "New Year's Eve on the pier" homepage.

Words and data come from content/*.json, like the rest of the site. The script bundle is separate:
see boardwalk/README.md.
"""
import json
import os
from html import escape as esc

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIRM = 'Hudson, Jones, Jaywork & Fisher'
UP = '../'


def load(name):
    with open(os.path.join(ROOT, 'content', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


# The words painted on the plane's banner. Each must appear word for word in that client's letter.
BANNERS = {
    'Lyn S.': 'We have 100% confidence',
    'Dave G.': 'I trust him completely',
    'Jessica N.': 'a smooth transaction!',
    'Ryan L.': 'both attorneys have been fantastic!',
    'Pete G.': 'Year in year out',
    'Paul': 'smooth and easy',
    'Dayna': 'completely satisfied',
    'Edward B.': 'local savvy, and people skills',
    'James J.': 'professional, efficient, and pain-free',
    'Caroline': 'professionally and swiftly',
    'Brian B.': 'outstanding over the years',
    'Mary P.': 'everyone in the office was wonderful',
    'Timothy': 'as if I am family',
    'Terrenna G.': 'Always very efficient',
    'John W.': 'loaded with professionals',
    'Matthew S.': 'handled right the first time!',
}

YEARS = [
    ('y1956', '1956', 'On December 31, David P. Buckson and George R. Wright share offices at 225 South State '
     'Street in Dover, and the firm begins. Buckson later serves as Attorney General, Lt. Governor and a Family '
     'Court Judge. Wright becomes a Superior Court Judge.'),
    ('y1960', 'About 1960', 'William S. Hudson joins them.'),
    ('y1977', '1977', 'The firm becomes Hudson, Jones and Jaywork.'),
    ('today', 'Today', f'{FIRM}, LLC is one of Southern Delaware’s oldest and largest law firms, with offices '
     'in Dover and Rehoboth Beach.'),
]


def build():
    attorneys, practices, letters = load('attorneys'), load('practices'), load('testimonials')
    meta = load('meta')['index.html']
    with open(os.path.join(ROOT, 'tools', 'delaware-outline.txt'), encoding='utf-8') as f:
        outline = f.read().strip()

    years = ''
    for stop, title, text in YEARS:
        more = f' <a href="{UP}about/">Read the full history</a>' if stop == 'today' else ''
        anchor = ' id="story"' if stop == 'y1956' else ''
        years += f'''
  <section class="year"{anchor} data-stop="{stop}"><div class="stage"><div class="panel">
    <h2>{title}</h2>
    <p>{esc(text)}{more}</p>
  </div></div></section>'''

    practice_items = ''.join(
        f'<li><a href="{UP}practice-areas/{p["slug"]}/" data-slug="{p["slug"]}" data-text="{esc(p["summary"])}" '
        f'data-go="{esc("Read about " + p["name"])}">{esc(p["name"])}</a></li>\n      ' for p in practices)
    attorney_items = ''.join(
        f'<li><a href="{UP}{a["slug"]}/" data-photo="{UP}{a["portrait"]}" data-text="{esc(a["summary"])}" '
        f'data-role="{esc(a["title"])}, {esc(a["office_label"])}" data-go="{esc("Meet " + a["name"])}">{esc(a["name"])}</a></li>\n      '
        for a in attorneys)

    figures = ''
    for i, t in enumerate(letters):
        banner = BANNERS[t['name']]
        assert banner in t['quote'], f'Banner is not a direct quote: {banner}'
        figures += (f'<figure data-banner="{esc(banner)}"><blockquote>{esc(t["quote"])}</blockquote>'
                    f'<figcaption>{esc(t["name"])}</figcaption></figure>\n      ')

    page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{esc(meta["title"])}</title>
<meta name="description" content="{esc(meta["description"])}" />
<meta name="robots" content="noindex" />
<meta name="theme-color" content="#1a0f45" />
<link rel="icon" href="{UP}assets/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" href="{UP}assets/favicon.png" />
<link rel="preload" href="fonts/ultra.woff2" as="font" type="font/woff2" crossorigin />
<link rel="preload" href="fonts/jost.woff2" as="font" type="font/woff2" crossorigin />
<link rel="stylesheet" href="style.css" />
<script src="app.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="backdrop" aria-hidden="true"><canvas id="pier"></canvas><div class="scrims"></div></div>
<canvas id="sparkler" aria-hidden="true"></canvas>
<svg width="0" height="0" aria-hidden="true" style="position:absolute"><path id="delaware-outline" fill="none" d="{outline}" /></svg>

<header>
  <a class="logo" href="#main"><img src="{UP}assets/logo-balanced.png" width="1561" height="162" alt="{esc(FIRM)}, LLC" /></a>
  <nav aria-label="Main">
    <a class="far" href="#story">Our story</a>
    <a href="#practice">Practice areas</a>
    <a href="#attorneys">Attorneys</a>
    <a class="far" href="#letters">Client letters</a>
    <a class="call" href="#offices">Call us</a>
  </nav>
</header>
<div class="controls">
  <button type="button" data-sound aria-pressed="false" hidden>Strike up the band</button>
  <button type="button" data-motion hidden>Pause motion</button>
</div>

<main id="main">
  <section class="hero" data-stop="hero"><div class="stage"><div class="panel">
    <h1>Founded on New Year’s Eve.</h1>
    <p>{esc(FIRM)} has practiced law in Delaware since December 31, 1956. We left the lights on.</p>
    <div class="acts"><a class="btn" href="#story">Walk the pier</a> <button class="btn alt" type="button" data-fire hidden>Set off fireworks</button></div>
  </div></div></section>
{years}

  <section id="practice" data-stop="practice"><div class="stage"><div class="panel">
    <h2 class="ridehead">Pick your ride.</h2>
    <ul class="names" data-list="practice">
      {practice_items.rstrip()}
    </ul>
    <div class="detail" data-detail="practice" aria-live="polite"><span data-name></span><p data-text></p><a data-go href="{UP}practice-areas/">All practice areas</a></div>
  </div></div></section>

  <section id="attorneys" data-stop="attorney"><div class="stage"><div class="panel">
    <h2 class="ridehead">Eleven attorneys, one enormous wheel.</h2>
    <ul class="names" data-list="attorney">
      {attorney_items.rstrip()}
    </ul>
    <div class="detail" data-detail="attorney" aria-live="polite"><span data-name></span><p><strong data-role></strong></p><p data-text></p><a data-go href="{UP}attorneys/">All attorneys</a></div>
  </div></div></section>

  <section id="letters" data-stop="letter"><div class="stage"><div class="panel">
    <h2>Our clients, by air mail</h2>
    <div data-letters aria-live="polite">
      {figures.rstrip()}
    </div>
    <div class="turn"><button type="button" data-prev>Previous letter</button><button type="button" data-next>Next letter</button><span data-count></span></div>
    <p class="fine">Client feedback reflects individual experiences. It does not guarantee or predict a similar outcome in any legal matter.</p>
  </div></div></section>

  <section id="offices" data-stop="office"><div class="stage"><div class="pans">
    <div class="panel" data-office="0">
      <p class="big">Dover</p>
      <a class="tel" href="tel:+13027347401">(302) 734-7401</a>
      <address>225 South State Street<br />Dover, DE 19901</address>
      <a class="plain" href="{UP}dover-office/">Visit the Dover office</a>
    </div>
    <div class="mid"><h2>Tip the scales.</h2><p>Call the office nearest you and tell us what you need help with.</p></div>
    <div class="panel" data-office="1">
      <p class="big">Rehoboth Beach</p>
      <a class="tel" href="tel:+13022279441">(302) 227-9441</a>
      <address>309 Rehoboth Avenue<br />Rehoboth Beach, DE&nbsp;19971</address>
      <a class="plain" href="{UP}rehoboth-office/">Visit the Rehoboth Beach office</a>
    </div>
  </div></div></section>
</main>

<footer>
  <div class="links"><a href="{UP}about/">About</a><a href="{UP}attorneys/">Attorneys</a><a href="{UP}practice-areas/">Practice areas</a><a href="{UP}links-and-resources/">FAQ &amp; Resources</a><a href="{UP}careers/">Careers</a><a href="{UP}contact-us/">Contact</a><a href="{UP}privacy-policy/">Privacy policy</a></div>
  <p class="fine">Please do not send confidential information until an attorney-client relationship has been established.</p>
  <p class="fine">Attorney Advertising. This website is for general information only and does not create an attorney-client relationship. © {esc(FIRM)}, LLC</p>
</footer>
</body>
</html>
'''
    out = os.path.join(ROOT, 'boardwalk', 'index.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(page)
    print('wrote', os.path.relpath(out, ROOT))


if __name__ == '__main__':
    build()
