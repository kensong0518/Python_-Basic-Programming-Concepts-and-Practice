/**
 * 記憶體假資料庫：讓模擬跑在「真的伺服器」上，而不是只測前端。
 * 認得這個程式實際會下的查詢，認不得的會印出來，免得默默回空值
 * 造成「看起來沒事其實沒測到」。
 */
export function makeMemDB() {
  const T = { users: [], exam_sessions: [], exam_results: [], feedback: [],
              question_reports: [], apcs_access_log: [], papers: [] };
  let seq = { users: 1, exam_results: 1, feedback: 1, question_reports: 1 };
  const unknown = [];

  const like = (sql, ...parts) => parts.every(p => sql.includes(p));

  async function query(sql, params = []) {
    const s = String(sql).replace(/\s+/g, ' ').trim();
    const p = params || [];

    if (/^(CREATE TABLE|ALTER TABLE|SELECT COLUMN_NAME)/i.test(s)) return [[]];

    // ---- users
    if (like(s, 'SELECT * FROM users WHERE google_sub')) return [T.users.filter(u => u.google_sub === p[0])];
    if (like(s, 'SELECT * FROM users WHERE email'))      return [T.users.filter(u => u.email === p[0])];
    if (like(s, 'SELECT * FROM users WHERE id'))         return [T.users.filter(u => String(u.id) === String(p[0]))];
    if (like(s, 'SELECT id FROM users WHERE id'))        return [T.users.filter(u => String(u.id) === String(p[0]))];
    if (like(s, 'INSERT INTO users')) {
      const id = seq.users++;
      T.users.push({ id, google_sub: p[0], email: p[1], name: p[2], picture: p[3],
        role: p[4], approval_status: p[5], school: null, class_name: null,
        created_at: new Date(), approved_at: p[6] ?? null, approved_by: null });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (/^UPDATE users SET/i.test(s)) {
      let n = 0;
      for (const u of T.users) {
        const idP = p[p.length - 1];
        if (String(u.id) !== String(idP)) continue;
        if (s.includes("approval_status = 'approved'")) { u.approval_status = 'approved'; }
        if (s.includes("approval_status = 'rejected'")) { u.approval_status = 'rejected'; }
        if (s.includes("approval_status = 'pending'"))  { u.approval_status = 'pending'; }
        if (s.includes('school =')) { u.school = p[0]; u.class_name = p[1]; if (p.length > 3) u.name = p[2]; }
        if (s.includes('name =') && s.includes('picture =')) { u.name = p[0]; u.picture = p[1]; }
        n++;
      }
      return [{ affectedRows: n }];
    }

    // ---- exam_sessions
    if (like(s, 'INSERT INTO exam_sessions')) {
      T.exam_sessions.push({ id: p[0], user_id: p[1], payload: p[2], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (like(s, 'FROM exam_sessions WHERE id')) {
      const r = T.exam_sessions.filter(e => e.id === p[0] && (p[1] === undefined || String(e.user_id) === String(p[1])));
      return [r];
    }
    if (like(s, 'DELETE FROM exam_sessions')) {
      const before = T.exam_sessions.length;
      if (s.includes('WHERE id')) T.exam_sessions = T.exam_sessions.filter(e => e.id !== p[0]);
      return [{ affectedRows: before - T.exam_sessions.length }];
    }

    // ---- exam_results
    if (like(s, 'INSERT INTO exam_results')) {
      const id = seq.exam_results++;
      T.exam_results.push({ id, user_id: p[0], lang: p[1], chapter: p[2], total_questions: p[3],
        correct_count: p[4], score: p[5], duration_sec: p[6], detail_json: p[7], submitted_at: new Date() });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (like(s, 'FROM exam_results') && /^SELECT/i.test(s)) {
      let rows = T.exam_results;
      if (s.includes('WHERE e.user_id') || s.includes('WHERE user_id'))
        rows = rows.filter(r => String(r.user_id) === String(p[0]));
      return [rows.map(r => {
        const u = T.users.find(x => String(x.id) === String(r.user_id)) || {};
        return { ...r, name: u.name, email: u.email, school: u.school, class_name: u.class_name, user_id: r.user_id };
      }).sort((a, b) => b.submitted_at - a.submitted_at)];
    }
    if (like(s, 'DELETE FROM exam_results')) {
      const before = T.exam_results.length;
      if (s.includes('WHERE id')) T.exam_results = T.exam_results.filter(r => String(r.id) !== String(p[0]));
      else T.exam_results = [];
      return [{ affectedRows: before - T.exam_results.length }];
    }

    // ---- feedback
    if (like(s, 'INSERT INTO feedback')) {
      const id = seq.feedback++;
      T.feedback.push({ id, user_id: p[0], kind: p[1], message: p[2], page: p[3], ua: p[4],
        shot_mime: p[5], shot: p[6], resolved: 0, created_at: new Date() });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (like(s, 'FROM feedback f JOIN users')) {
      return [T.feedback.map(f => {
        const u = T.users.find(x => String(x.id) === String(f.user_id)) || {};
        return { id: f.id, kind: f.kind, message: f.message, page: f.page, ua: f.ua,
          resolved: f.resolved, created_at: f.created_at, has_shot: f.shot ? 1 : 0,
          name: u.name, email: u.email, school: u.school, class_name: u.class_name };
      }).sort((a, b) => a.resolved - b.resolved || b.created_at - a.created_at)];
    }
    if (like(s, 'SELECT shot, shot_mime FROM feedback')) {
      return [T.feedback.filter(f => String(f.id) === String(p[0]))];
    }
    if (like(s, 'SELECT id FROM feedback WHERE id')) return [T.feedback.filter(f => String(f.id) === String(p[0]))];
    if (like(s, 'UPDATE feedback SET resolved')) {
      let n = 0; for (const f of T.feedback) if (String(f.id) === String(p[0])) { f.resolved = 1; n++; }
      return [{ affectedRows: n }];
    }
    if (like(s, 'UPDATE feedback SET shot')) return [{ affectedRows: 0 }];
    if (like(s, 'DELETE FROM feedback')) return [{ affectedRows: 0 }];

    // ---- question_reports
    if (like(s, 'INSERT INTO question_reports')) {
      const id = seq.question_reports++;
      T.question_reports.push({ id, user_id: p[0], lang: p[1], gen: p[2], ch: p[3],
        payload: p[4], note: p[5], resolved: 0, created_at: new Date() });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (like(s, 'SELECT COUNT(*) AS n FROM question_reports')) {
      return [[{ n: T.question_reports.filter(r => String(r.user_id) === String(p[0])).length }]];
    }
    if (like(s, 'SELECT id FROM question_reports')) return [[]];
    if (like(s, 'FROM question_reports r JOIN users') || like(s, 'r.payload')) {
      return [T.question_reports.map(r => {
        const u = T.users.find(x => String(x.id) === String(r.user_id)) || {};
        return { ...r, name: u.name, email: u.email, school: u.school, class_name: u.class_name };
      })];
    }
    if (like(s, 'UPDATE question_reports')) return [{ affectedRows: 1 }];
    if (like(s, 'DELETE FROM question_reports')) return [{ affectedRows: 0 }];

    // ---- 其他
    if (like(s, 'INSERT INTO apcs_access_log')) { T.apcs_access_log.push({ user_id: p[0], ip: p[1] }); return [{ affectedRows: 1 }]; }
    if (like(s, 'INSERT INTO papers')) { T.papers.push({ code: p[0], user_id: p[1], payload: p[2], created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (like(s, 'FROM papers WHERE code')) return [T.papers.filter(x => x.code === p[0])];
    if (like(s, 'DELETE FROM')) return [{ affectedRows: 0 }];
    if (like(s, 'SELECT school, class_name, COUNT')) {
      const m = new Map();
      for (const u of T.users) { const k = (u.school || '') + '|' + (u.class_name || '');
        m.set(k, (m.get(k) || 0) + 1); }
      return [[...m].map(([k, total]) => ({ school: k.split('|')[0], class_name: k.split('|')[1], total }))];
    }
    if (like(s, 'FROM users')) {
      let rows = T.users;
      if (s.includes("role = 'student'")) rows = rows.filter(u => u.role === 'student');
      if (s.includes("approval_status = 'pending'")) rows = rows.filter(u => u.approval_status === 'pending');
      return [rows];
    }

    unknown.push(s.slice(0, 110));
    return [[]];
  }

  return { query, tables: T, unknown, getConnection: async () => ({ query, release(){}, beginTransaction: async()=>{}, commit: async()=>{}, rollback: async()=>{} }) };
}
