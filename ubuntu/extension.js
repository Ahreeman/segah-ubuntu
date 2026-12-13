import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import Soup from 'gi://Soup?version=3.0';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {BoxPointer, PopupAnimation} from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {dayKey, localDates, parseTodayPage, TODAY_URL} from './calendar.js';

const HOVER_POLL_MS = 80;
const EDGE_WIDTH = 144;
const EDGE_HEIGHT = 10;
const SHOW_DELAY_MS = 300;
const HIDE_DELAY_MS = 400;
const RETRY_US = 10 * 60 * GLib.USEC_PER_SEC;
const MAX_PAGE_BYTES = 512 * 1024;
const MAX_EVENTS = 5;

function label(text, style, wrap = false) {
    const actor = new St.Label({text, style_class: style, x_expand: true});
    actor.clutter_text.line_wrap = wrap;
    if (wrap)
        actor.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
    return actor;
}

function bounds(actor) {
    if (!actor?.mapped || !actor.get_paint_opacity())
        return null;
    const [x, y] = actor.get_transformed_position();
    const [width, height] = actor.get_transformed_size();
    return {x, y, width, height};
}

function contains(rect, x, y) {
    return rect && x >= rect.x && y >= rect.y &&
        x < rect.x + rect.width && y < rect.y + rect.height;
}

function clockOnMonitor(clock, monitor) {
    if (!clock || !monitor)
        return false;

    const x = clock.x + clock.width / 2;
    const y = clock.y + clock.height / 2;
    return contains(monitor, x, y);
}

function link(text, url, style) {
    const title = label(text, '', true);
    const button = new St.Button({
        accessible_name: text,
        child: title,
        can_focus: true,
        style_class: style,
        x_expand: true,
    });
    button.connect('clicked', () => {
        try {
            Gio.AppInfo.launch_default_for_uri(url, null);
        } catch (error) {
            console.warn(`Segah: could not open calendar link: ${error.message}`);
        }
    });
    return button;
}

async function readPage(session, cancellable) {
    const message = Soup.Message.new('GET', TODAY_URL);
    message.set_flags(Soup.MessageFlags.NO_REDIRECT);
    const stream = await new Promise((resolve, reject) => {
        session.send_async(message, GLib.PRIORITY_DEFAULT, cancellable, (source, result) => {
            try {
                resolve(source.send_finish(result));
            } catch (error) {
                reject(error);
            }
        });
    });

    try {
        if (message.get_status() !== Soup.Status.OK)
            throw new Error(`HTTP ${message.get_status()}`);
        const body = new Uint8Array(MAX_PAGE_BYTES);
        let total = 0;
        while (true) {
            const chunk = await new Promise((resolve, reject) => {
                stream.read_bytes_async(16 * 1024, GLib.PRIORITY_DEFAULT, cancellable,
                    (source, result) => {
                        try {
                            resolve(source.read_bytes_finish(result).get_data());
                        } catch (error) {
                            reject(error);
                        }
                    });
            });
            if (!chunk?.length)
                return new TextDecoder().decode(body.subarray(0, total));
            if (total + chunk.length > body.length)
                throw new Error('calendar page exceeded the download limit');
            body.set(chunk, total);
            total += chunk.length;
        }
    } finally {
        stream.close_async(GLib.PRIORITY_DEFAULT, null, null);
    }
}

export default class SegahExtension extends Extension {
    enable() {
        this._clock = Main.panel.statusArea.dateMenu;
        this._session = new Soup.Session({timeout: 8, user_agent: 'Segah/2.0 (GNOME Shell)'});
        this._day = '';
        this._result = null;
        this._request = null;
        this._lastAttempt = 0;
        this._isOpen = false;
        this._hoverSource = null;
        this._hoverSince = 0;
        this._openSource = null;
        this._leaveSince = 0;
        this._hoverTimer = 0;
        this._dayTimer = 0;
        this._signals = [];

        // A non-reactive anchor positions the popover without covering any
        // app input when the pointer reaches the edge.
        this._edgeAnchor = new St.Widget({width: 1, height: 1, reactive: false});
        Main.uiGroup.add_child(this._edgeAnchor);

        this._popup = new BoxPointer(St.Side.TOP);
        this._popup.style_class = 'segah-popup';
        this._popup.reactive = true;
        this._popup.track_hover = true;
        this._popup.hide();
        this._content = new St.BoxLayout({vertical: true, style_class: 'segah-card'});
        this._content.set_text_direction(Clutter.TextDirection.RTL);
        this._popup.bin.set_child(this._content);
        Main.layoutManager.addTopChrome(this._popup);

        if (this._clock?.menu)
            this._connect(this._clock.menu, 'open-state-changed', (_, open) => {
                if (open)
                    this._close();
            });
        this._connect(Main.layoutManager, 'monitors-changed', () => this._close());
        this._connect(Main.layoutManager, 'system-modal-opened', () => this._close());
        this._connect(Main.overview, 'showing', () => this._close());
        this._connect(Main.overview, 'hiding', () => this._close());
        this._connect(Main.sessionMode, 'updated', () => {
            if (Main.sessionMode.isLocked)
                this._close();
        });
        this._hoverTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, HOVER_POLL_MS, () => {
            this._updateHover();
            return GLib.SOURCE_CONTINUE;
        });
    }

    disable() {
        for (const [object, id] of this._signals ?? [])
            object.disconnect(id);
        this._signals = [];

        if (this._hoverTimer) {
            GLib.Source.remove(this._hoverTimer);
            this._hoverTimer = 0;
        }
        this._close();
        this._request?.cancel();
        this._request = null;
        this._session?.abort();
        this._session = null;

        if (this._popup) {
            Main.layoutManager.removeChrome(this._popup);
            this._popup.destroy();
        }
        this._popup = null;
        this._edgeAnchor?.destroy();
        this._edgeAnchor = null;
        this._content = null;
        this._clock = null;
        this._result = null;
    }

    _connect(object, signal, callback) {
        this._signals.push([object, object.connect(signal, callback)]);
    }

    _updateHover() {
        const overview = Main.overview.visible;
        if (Main.sessionMode.isLocked || Main.sessionMode.isGreeter ||
            this._clock?.menu?.isOpen || Main.modalCount > (overview ? 1 : 0)) {
            if (this._hoverSource || this._isOpen)
                this._close();
            return;
        }

        const [x, y] = global.get_pointer();
        const monitors = Main.layoutManager.monitors;
        const monitor = monitors.find(item => contains(item, x, y));
        const clock = bounds(this._clock);
        const clockMonitor = monitors.find(item => clockOnMonitor(clock, item));
        let source = null;
        if (clockMonitor === monitor && monitor && contains(clock, x, y)) {
            source = this._clock;
        } else if (!overview && monitor && monitor !== clockMonitor &&
            y < monitor.y + EDGE_HEIGHT &&
            Math.abs(x - monitor.x - monitor.width / 2) < EDGE_WIDTH / 2) {
            source = monitor;
        }

        if (this._isOpen && ((source && source !== this._openSource) ||
            (this._openSource === this._clock && !clockMonitor))) {
            this._close();
        }

        const now = GLib.get_monotonic_time();
        if (this._isOpen) {
            if (source || contains(bounds(this._popup), x, y)) {
                this._leaveSince = 0;
            } else if (!this._leaveSince) {
                this._leaveSince = now;
            } else if (now - this._leaveSince >= HIDE_DELAY_MS * 1000) {
                this._close();
            }
            return;
        }

        if (source !== this._hoverSource) {
            this._hoverSource = source;
            this._hoverSince = now;
            if (source && source !== this._clock) {
                // Give Clutter time to allocate the anchor before setting the
                // BoxPointer position after the hover delay.
                this._edgeAnchor.set_position(Math.floor(source.x + source.width / 2), source.y);
            }
        }
        if (source && now - this._hoverSince >= SHOW_DELAY_MS * 1000)
            this._open(source);
    }

    _open(source) {
        this._openSource = source;
        this._isOpen = true;
        const date = new Date();
        this._refresh(date);
        this._render(date);
        this._popup.setPosition(source === this._clock ? this._clock : this._edgeAnchor, 0.5);
        this._popup.open(PopupAnimation.FADE);

        this._dayTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => {
            const now = new Date();
            const changed = this._day !== dayKey(now);
            this._refresh(now);
            if (changed)
                this._render(now);
            return GLib.SOURCE_CONTINUE;
        });
    }

    _close() {
        this._hoverSource = null;
        this._hoverSince = 0;
        this._openSource = null;
        this._leaveSince = 0;
        if (this._dayTimer) {
            GLib.Source.remove(this._dayTimer);
            this._dayTimer = 0;
        }
        if (this._isOpen) {
            this._isOpen = false;
            this._popup.close(PopupAnimation.NONE);
        }
    }

    _refresh(date) {
        const today = dayKey(date);
        if (today !== this._day) {
            this._request?.cancel();
            this._request = null;
            this._day = today;
            this._result = null;
            this._lastAttempt = 0;
        }

        const now = GLib.get_monotonic_time();
        if (this._result?.occasions || this._request ||
            (this._lastAttempt && now - this._lastAttempt < RETRY_US))
            return;
        this._lastAttempt = now;
        this._request = new Gio.Cancellable();
        this._fetchToday(date, this._request);
    }

    async _fetchToday(date, request) {
        try {
            const html = await readPage(this._session, request);
            if (request === this._request)
                this._result = parseTodayPage(html, date);
        } catch (error) {
            if (!request.is_cancelled())
                console.debug(`Segah: occasions unavailable: ${error.message}`);
        } finally {
            if (request === this._request) {
                this._request = null;
                if (this._isOpen) {
                    const now = new Date();
                    if (this._day !== dayKey(now))
                        this._refresh(now);
                    this._render(now);
                }
            }
        }
    }

    _render(date) {
        const dates = localDates(date);
        const data = this._result;
        const list = data?.occasions;
        this._content.destroy_all_children();
        const header = new St.BoxLayout({style_class: 'segah-header'});
        header.set_text_direction(Clutter.TextDirection.LTR);

        const datesBox = new St.BoxLayout({vertical: true, style_class: 'segah-dates',
            x_expand: true});
        datesBox.add_child(label(dates.weekday, 'segah-weekday'));
        datesBox.add_child(label(dates.solar, 'segah-solar'));
        datesBox.add_child(label(`میلادی  ${dates.gregorian}`, 'segah-date'));
        const hijri = data?.hijri ?? `${dates.hijri} (تقریبی)`;
        datesBox.add_child(label(`قمری  ${hijri}`, 'segah-date'));

        const day = new St.Label({text: dates.solarDay, style_class: 'segah-day',
            y_align: Clutter.ActorAlign.CENTER});
        header.add_child(day);
        header.add_child(datesBox);
        this._content.add_child(header);

        const section = new St.BoxLayout({vertical: true, style_class: 'segah-occasions'});
        const holiday = list?.some(occasion => occasion.holiday);
        section.add_child(label(holiday ? 'مناسبت‌های امروز · تعطیل رسمی' : 'مناسبت‌های امروز',
            holiday ? 'segah-heading segah-holiday' : 'segah-heading'));
        if (!list?.length) {
            const message = list ? 'مناسبتی ثبت نشده است' : this._request
                ? 'در حال دریافت مناسبت‌ها…' : 'مناسبت‌ها در دسترس نیستند';
            section.add_child(label(message, 'segah-status', true));
        } else {
            for (const {text, url, holiday} of list.slice(0, MAX_EVENTS)) {
                const style = holiday ? 'segah-event segah-holiday' : 'segah-event';
                const title = `•  ${text}`;
                section.add_child(url ? link(title, url, style) : label(title, style, true));
            }
        }
        this._content.add_child(section);
        this._content.add_child(link('مشاهدهٔ تقویم در time.ir', TODAY_URL, 'segah-source'));
    }
}
