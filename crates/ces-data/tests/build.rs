//! 받기 → 줄이기 → 색인을 지어낸 작은 답으로 끝까지 돌려 본다.
//! 공식 전시사 자료는 레포에 두지 않는다. 여기 회사 이름은 지어낸 것이다.

use ces_core::Index;
use ces_data::fetch::fetch_all;
use ces_data::places::{check, Places};
use ces_data::shrink::{build, build_with, AwardCarry, Intro, Tables};
use ces_data::source::{file_name, Dir};
use serde_json::{json, Value};
use std::path::PathBuf;

fn repo(path: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").join(path)
}

fn read(path: &str) -> Value {
    serde_json::from_str(&std::fs::read_to_string(repo(path)).unwrap()).unwrap()
}

fn exhibitor(id: &str, name: &str, booths: &[&str], halls: &[&str], extra: Value) -> Value {
    let mut fields = json!({
        "exhid_l": id,
        "exhname_t": name,
        "booths_la": booths.iter().map(|b| format!("{b}randomstring")).collect::<Vec<_>>(),
        "hallid_la": halls,
    });
    for (k, v) in extra.as_object().unwrap() {
        fields[k] = v.clone();
    }
    json!({ "fields": fields, "id": format!("{id}-Exhibitor-CES27") })
}

fn page(hits: Vec<Value>, found: f64) -> Value {
    json!({ "SUCCESS": true, "DATA": { "totalhits": found, "results": { "exhibitor": { "found": found, "hit": hits } } } })
}

/// 지어낸 답을 폴더에 쓴다. 파일 이름은 도구가 물음에서 만드는 이름과 같다.
fn fake_site(dir: &std::path::Path) {
    fake_site_with(dir, true)
}

/// `marks`가 거짓이면 2026-12-04의 공식 답처럼 혁신상 표시 없이(빈 `icons`만) 온다.
fn fake_site_with(dir: &std::path::Path, marks: bool) {
    let put = |query: &str, body: Value| std::fs::write(dir.join(file_name(query)), body.to_string()).unwrap();
    let zeta = exhibitor("ID03", " Zeta  Home ", &["52011A", "Wynn Encore Latour 2"], &["X", "P"], json!({ "exhdesc_t": "Zeta Home makes quiet kitchen helpers for small homes. Second sentence." }));
    let alpha = exhibitor(
        "ID01",
        "Alpha Robotics",
        &["14731"],
        &["A"],
        if marks {
            json!({ "exhdesc_t": "Alpha builds arms.", "exhicons_l": "\"[{\"columnname\":\"innovation\",\"title\":\"Innovation Awards Honoree\"}]\"", "exhfeatured_t": "1" })
        } else {
            json!({ "exhdesc_t": "Alpha builds arms.", "icons": [], "tags": [], "exhfeatured_t": "1" })
        },
    );
    let samsung = exhibitor("ID02", "Samsung Electronics, Inc.", &["CP120", "Mystery Room"], &["L", "QX"], json!({}));
    // 전시사 목록은 두 쪽으로 온다 (found 3, 첫 쪽 2곳).
    put("action=search&searchtype=exhibitorgallery&searchsize=500&start=0", page(vec![zeta.clone(), alpha.clone()], 3.0));
    put("action=search&searchtype=exhibitorgallery&searchsize=500&start=500", page(vec![samsung.clone()], 3.0));
    put(
        "action=getsearchoptions&function=getsearchcategories&exhibitorgallery=true",
        json!({ "DATA": [
            { "fieldvalue": 999999999, "fielddisplay": "- View All -" },
            { "fieldvalue": 1, "fielddisplay": "Robotics" },
            { "fieldvalue": 2, "fielddisplay": "Smart Home & Appliances" },
            { "fieldvalue": 3, "fielddisplay": "Brand New Field" }
        ] }),
    );
    let cat = |name: &str, ids: &str| json!({ "DATA": { "results": { "category": { "found": 1, "hit": [{ "fields": { "category_t": name, "exhid_t": ids } }] } } } });
    put("action=search&searchtype=category&search=Robotics&searchsize=50&start=0", cat("Robotics", "ID01, ID03, "));
    put("action=search&searchtype=category&search=Smart%20Home%20%26%20Appliances&searchsize=50&start=0", cat("Smart Home & Appliances", "ID03"));
    put("action=search&searchtype=category&search=Brand%20New%20Field&searchsize=50&start=0", json!({ "DATA": { "results": {} } }));
    put("action=getsearchoptions&function=getcountries", json!({ "DATA": [{ "fieldvalue": "Japan", "fielddisplay": "Japan" }, { "fieldvalue": "South Korea", "fielddisplay": "South Korea" }] }));
    put("action=search&searchtype=country&search=Japan&searchsize=500&start=0", page(vec![alpha], 1.0));
    put("action=search&searchtype=country&search=South%20Korea&searchsize=500&start=0", page(vec![zeta, samsung], 2.0));
}

fn built(intro: Intro) -> ces_data::shrink::Output {
    static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let n = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let dir = std::env::temp_dir().join(format!("ces-data-test-{}-{n}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    fake_site(&dir);
    let raw = fetch_all(&mut Dir { dir: dir.clone() }, &mut |_| {}).expect("받는다");
    std::fs::remove_dir_all(&dir).ok();
    let places = Places::load(&repo("data/places.json")).expect("장소 자료");
    let tables = Tables::from_json(&read("data/categories.json"), &read("data/aliases.json"));
    build(&raw, &places, intro, &tables, "2026-11-20T01:02:03Z")
}

/// 혁신상 표시가 있는 답(`marks`)이나 없는 답으로, 이어받을 표시(`carry`)를 주고 짓는다.
fn built_with_carry(marks: bool, carry: Option<&AwardCarry>) -> ces_data::shrink::Output {
    static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let n = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let dir = std::env::temp_dir().join(format!("ces-data-carry-{}-{n}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    fake_site_with(&dir, marks);
    let raw = fetch_all(&mut Dir { dir: dir.clone() }, &mut |_| {}).expect("받는다");
    std::fs::remove_dir_all(&dir).ok();
    let places = Places::load(&repo("data/places.json")).expect("장소 자료");
    let tables = Tables::from_json(&read("data/categories.json"), &read("data/aliases.json"));
    build_with(&raw, &places, Intro::LinkOnly, &tables, "2026-12-04T01:02:03Z", carry)
}

/// 줄마다 (id, 혁신상 표시).
fn awards_of(out: &ces_data::shrink::Output) -> Vec<(String, u64)> {
    out.exhibitors["ex"].as_array().unwrap().iter().map(|r| (r[0].as_str().unwrap().to_string(), r[5].as_u64().unwrap())).collect()
}

#[test]
fn 공식_답에_혁신상이_0개면_이어받은_것을_쓴다() {
    // 이어받을 표시 셋 가운데 GONE은 지금 답에 없는 전시사다: 표시도 같이 빠진다.
    let carry = AwardCarry::from_json(&json!({ "day": "2026-11-30", "marks": { "ID01": 1, "ID03": 3, "GONE": 2 } })).unwrap();
    let out = built_with_carry(false, Some(&carry));
    assert_eq!(awards_of(&out), vec![("ID01".to_string(), 1), ("ID02".to_string(), 0), ("ID03".to_string(), 3)]);
    assert_eq!(out.meta["awards"], 2);
    // 앱이 사실대로 보이게 그 표시를 받은 날을 적는다. 전시사 자료의 받은 날은 오늘 그대로다.
    assert_eq!(out.meta["awardsFrom"], "2026-11-30");
    assert_eq!(out.meta["v"], "2026-12-04");
    assert!(out.warnings.iter().any(|w| w.contains("2026-11-30 공식 자료의 표시를 이어받았다") && w.contains("3곳 가운데 지금도 있는 전시사 2곳")), "{:?}", out.warnings);
}

#[test]
fn 공식_답에_혁신상이_있으면_새_것이_이긴다() {
    // 공식 답에 표시가 하나라도 있으면 이어받지 않는다: ID03은 옛 표시가 있어도 0이다.
    let carry = AwardCarry::from_json(&json!({ "day": "2026-11-30", "marks": { "ID03": 3, "ID02": 1 } })).unwrap();
    let out = built_with_carry(true, Some(&carry));
    assert_eq!(awards_of(&out), vec![("ID01".to_string(), 1), ("ID02".to_string(), 0), ("ID03".to_string(), 0)]);
    assert_eq!(out.meta["awards"], 1);
    assert!(out.meta["awardsFrom"].is_null());
    assert!(!out.warnings.iter().any(|w| w.contains("혁신상")), "{:?}", out.warnings);
}

#[test]
fn 이어받을_것이_없으면_0개라고_알린다() {
    let out = built_with_carry(false, None);
    assert_eq!(out.meta["awards"], 0);
    assert!(out.meta["awardsFrom"].is_null());
    assert!(out.warnings.iter().any(|w| w.contains("혁신상 표시가 하나도 없다")), "{:?}", out.warnings);
    // 맞는 전시사가 하나도 없는 표시 파일도 이어받지 않는다.
    let stale = AwardCarry::from_json(&json!({ "day": "2026-11-30", "marks": { "GONE": 2 } })).unwrap();
    let out = built_with_carry(false, Some(&stale));
    assert_eq!(out.meta["awards"], 0);
    assert!(out.meta["awardsFrom"].is_null());
}

#[test]
fn 레포의_이어받을_표시_파일이_읽힌다() {
    let v = read("data/awards-carry.json");
    let carry = AwardCarry::from_json(&v).expect("data/awards-carry.json");
    assert!(carry.marks.len() > 100, "표시 {}곳", carry.marks.len());
    assert_eq!(v["n"].as_u64().unwrap() as usize, carry.marks.len());
    assert_eq!(v["source"], "https://exhibitors.ces.tech/8_0/");
    assert_eq!(v["fetchedAt"].as_str().unwrap().get(..10), Some(carry.day.as_str()));
}

#[test]
fn 받아서_줄인다() {
    let out = built(Intro::LinkOnly);
    let x = &out.exhibitors;
    assert_eq!(x["n"], 3);
    assert_eq!(x["v"], "2026-11-20");
    assert_eq!(x["fetchedAt"], "2026-11-20T01:02:03Z");
    assert_eq!(x["src"], "https://exhibitors.ces.tech/8_0/");
    assert_eq!(x["cats"], json!(["Robotics", "Smart Home & Appliances", "Brand New Field"]));
    assert_eq!(x["catsKo"], json!(["로봇", "스마트홈·가전", ""]));
    // 나라는 전시사가 많은 차례.
    assert_eq!(x["countries"], json!(["South Korea", "Japan"]));
    // 이름 차례로 서고, 부스마다 장소가 붙는다. 소개는 싣지 않는다.
    assert_eq!(
        x["ex"],
        json!([
            ["ID01", "Alpha Robotics", "", 1, "0", 1, 1, ["14731@LVCC_N"]],
            ["ID02", "Samsung Electronics, Inc.", "", 0, "", 0, 0, ["CP120@LVCC_CP", "Mystery Room@HALL_QX"]],
            ["ID03", "Zeta Home", "", 0, "0.1", 0, 0, ["52011A@VEN_AD", "Wynn Encore Latour 2@WYNN"]]
        ])
    );
    let m = &out.meta;
    assert_eq!((m["exhibitors"].as_u64(), m["korea"].as_u64(), m["awards"].as_u64()), (Some(3), Some(2), Some(1)));
    assert_eq!((m["booths"].as_u64(), m["unplacedBooths"].as_u64()), (Some(5), Some(1)));
    assert_eq!(m["companyIntro"], "link-only");
    assert_eq!(m["places"]["edition"], "2026-09-29");
    // 사람이 볼 것 둘: 한글 이름이 없는 분야, 장소를 못 정한 부스.
    assert_eq!(out.warnings.len(), 2, "{:?}", out.warnings);
    assert!(out.warnings.iter().any(|w| w.contains("Brand New Field")));
    assert!(out.warnings.iter().any(|w| w.contains("Mystery Room@HALL_QX")));
}

#[test]
fn 설정을_바꾸면_첫_문장이_실린다() {
    let out = built(Intro::FirstSentence);
    assert_eq!(out.exhibitors["intro"], "first-sentence");
    assert_eq!(out.exhibitors["ex"][0][2], "Alpha builds arms.");
    assert_eq!(out.exhibitors["ex"][1][2], "");
    assert_eq!(out.exhibitors["ex"][2][2], "Zeta Home makes quiet kitchen helpers for small homes.");
}

#[test]
fn 만든_색인으로_코어가_찾는다() {
    let out = built(Intro::LinkOnly);
    let ix = Index::parse(out.index).expect("코어가 색인을 읽는다");
    assert_eq!(ix.rows(), 3);
    assert_eq!(ix.search("samsung", 10), [1]);
    assert_eq!(ix.search("삼성", 10), [1], "별칭 낱말과 한글로 부르는 이름");
    assert_eq!(ix.search("로봇", 10), [0, 2], "분야 한글 이름. 이름에 robotics가 있는 줄이 먼저");
    assert_eq!(ix.search("robot", 10), [0, 2]);
    assert_eq!(ix.search("한국", 10), [1, 2]);
    assert_eq!(ix.search("14731", 10), [0], "부스 번호");
    assert_eq!(ix.search("노스 홀", 10), [0], "장소 한글 이름");
    assert_eq!(ix.search("wynn", 10), [2]);
    assert_eq!(ix.search("japan robotics", 10), [0]);
    assert!(ix.search("quiet kitchen", 10).is_empty(), "소개 글은 색인에 넣지 않는다");
}

#[test]
fn 장소_자료에_잘못이_없다() {
    let json = read("data/places.json");
    assert_eq!(check(&json), Vec::<String>::new());
    let places = Places::from_json(json).unwrap();
    let (count, guess) = places.counts();
    assert_eq!(count, 31);
    assert_eq!(guess, 31, "정식 배치도가 열리기 전이라 모든 곳이 짐작이다");
}

#[test]
fn 장소_자료의_잘못을_찾는다() {
    let mut json = read("data/places.json");
    json["places"][0]["c"] = json!("mars");
    json["places"][1]["boothSpots"] = json!("maybe");
    json["places"][2]["maps"] = json!({ "venue": "NOWHERE", "query": "" });
    json["boothRules"]["halls"]["A"] = json!("LVCC_MOON");
    json["mapsUrls"]["search"] = json!("https://www.google.com/maps/search/?api=1&key=SECRET&query={query}");
    let bad = check(&json);
    for want in ["없는 캠퍼스 `mars`", "boothSpots", "maps.query", "maps.venue `NOWHERE`", "`LVCC_MOON`", "mapsUrls.search"] {
        assert!(bad.iter().any(|b| b.contains(want)), "`{want}`가 없다: {bad:?}");
    }
    assert_eq!(bad.len(), 6, "{bad:?}");
}

#[test]
fn 부스에서_장소를_정한다() {
    let places = Places::load(&repo("data/places.json")).unwrap();
    let cases = [
        ("5131", "NN", "LVCC_W"),
        ("14731", "A", "LVCC_N"),
        ("20101", "B", "LVCC_C"),
        ("31018", "D", "LVCC_S1"),
        ("36001", "D", "LVCC_S2"),
        ("40112", "C", "LVCC_S3"),
        ("52011A", "X", "VEN_AD"),
        ("60215", "M", "VEN_G"),
        ("99999", "A", "UNKNOWN"),
        ("CP120", "L", "LVCC_CP"),
        ("Silver 3 - 2", "L", "LVCC_SILVER3"),
        ("DL-4", "NN", "LVCC_DIAMOND"),
        ("GL-12", "B", "LVCC_GL"),
        ("N253", "E", "LVCC_N_MTG"),
        ("W218", "RR", "LVCC_W_MTG"),
        ("C107", "B", "LVCC_C_MTG"),
        ("S225", "D", "LVCC_S_MTG"),
        ("Marco Polo 701", "H", "VEN_L1"),
        ("Titian 2201", "H", "VEN_L2"),
        ("Venetian H", "H", "VEN_BALL"),
        ("Venetian Palazzo Hospitality Suites", "J", "VEN_TOWER"),
        ("San Polo 3401", "H", "VEN_L3"),
        ("Zeno 4601", "Y", "VEN_L4"),
        ("Suite 29-207", "U", "VEN_TOWER"),
        ("Wynn Encore Latour 2", "P", "WYNN"),
        ("FT-12", "O", "FONT"),
        ("Fontainebleau Ballroom", "AAA", "FONT"),
        ("Westgate Suite", "N", "WESTGATE"),
        ("Resorts World Suite", "TT", "RW"),
        ("ARIA Hospitality Suites", "AA", "ARIA"),
        ("Vdara Suite", "BB", "VDARA"),
        ("Condesa 3", "YY", "COSMO"),
        ("Beach Lot", "HH", "BEACH"),
        ("Bellagio Hospitality Suites", "MM", "BELLAGIO"),
        ("Somewhere Else", "MM", "BELLAGIO"),
        ("Somewhere Else", "GG", "ARIA"),
        ("Somewhere Else", "QX", "HALL_QX"),
        ("Somewhere Else", "", "UNKNOWN"),
    ];
    for (booth, hall, want) in cases {
        assert_eq!(places.rules.place_of(booth, hall), want, "{booth} · {hall}");
    }
}

/// 가짜 일기 셋(지어낸 사람 · 지어낸 회사)을 네 태그 한 장으로 만들면 docs의 예시와 글자까지 같다.
/// 한 장의 꼴을 바꾸면 예시도 같이 다시 만든다:
/// cargo run -p ces-data -- sort-diary --in crates/ces-data/tests/fixtures/diary --made-at 2027-01-15T00:00:00Z --out docs/네태그_한장_예시.md
#[test]
fn 가짜_일기_셋으로_네_태그_한_장() {
    use ces_data::diary::{merge, one_page, read_bundle};
    let bundles: Vec<_> = ["fake-a.json", "fake-b.json", "fake-c.json"].iter().map(|f| read_bundle(&read(&format!("crates/ces-data/tests/fixtures/diary/{f}"))).expect("가짜 일기")).collect();
    let all = merge(bundles);
    assert_eq!(all.len(), 6);
    let page = one_page(&all, "2027-01-15T00:00:00Z");
    let example = std::fs::read_to_string(repo("docs/네태그_한장_예시.md")).unwrap();
    assert_eq!(page, example, "docs/네태그_한장_예시.md를 다시 만들어야 한다");
    // 같은 회사를 큰 글자 · 작은 글자가 달라도 한 칸으로 묶고, 두 사람의 글이 같이 있다.
    assert!(page.contains("### Alpha Robotics (지어낸 회사) (부스 14731) · 일기 2개"));
    assert!(page.contains("(가짜 가, 2027-01-06)") && page.contains("(가짜 나, 2027-01-06)"));
    // 이 셋은 "누구의 어떤 문제를 푸나"(R64) 칸이 없는 옛 파일이다. 예시와 글자까지 같다는 것이 "옛 파일도 그대로 읽힌다"의 증거다.
    assert!(!page.contains("푸는 문제"));
}

/// "누구의 어떤 문제를 푸나"(R64) 칸이 든 파일을 옛 파일 셋과 같이 읽는다: 적은 회사 줄 아래에만 "푸는 문제"가 나온다.
#[test]
fn 푸는_문제가_든_파일과_옛_파일을_같이_읽는다() {
    use ces_data::diary::{merge, one_page, read_bundle};
    let old: Vec<_> = ["fake-a.json", "fake-b.json", "fake-c.json"].iter().map(|f| read_bundle(&read(&format!("crates/ces-data/tests/fixtures/diary/{f}"))).expect("가짜 일기")).collect();
    assert!(old.iter().flatten().all(|e| e.problem.is_empty()), "옛 파일의 일기에는 푸는 문제가 비어 있다");
    let new = read_bundle(&read("crates/ces-data/tests/fixtures/diary-problem/fake-problem.json")).expect("푸는 문제가 든 가짜 일기");
    assert_eq!(new.len(), 4, "푸는 문제만 적은 일기도 한 개로 센다");
    assert_eq!(new.iter().filter(|e| !e.problem.is_empty()).count(), 3);
    let mut bundles = old;
    bundles.push(new);
    let all = merge(bundles);
    assert_eq!(all.len(), 10);
    let page = one_page(&all, "2027-01-15T00:00:00Z");
    // 회사 줄 바로 아래. 옛 파일의 같은 회사 일기와 한 칸으로 묶인다.
    let job = page.split("\n## ").find(|s| s.starts_with("취준생")).unwrap();
    assert!(job.contains("### Alpha Robotics (지어낸 회사) (부스 14731) · 일기 3개\n\n푸는 문제\n\n- 물류 창고 직원 · 무거운 짐 나르기 (가짜 라, 2027-01-06)\n\n본 것\n\n- 로봇 팔이 컵을 집어 옮긴다."));
    assert!(page.contains("- 혼자 사는 어르신 · 불 끄는 것을 잊음 (가짜 라, 2027-01-07)\n"), "줄바꿈은 빈칸 하나로");
    assert!(page.contains("### Delta Care (지어낸 회사)\n\n푸는 문제\n\n- 밤에 일하는 간호사 · 기록 쓰는 시간 (가짜 라, 2027-01-08)\n"));
    assert_eq!(page.matches("\n푸는 문제\n").count(), 4, "학생 · 취준생의 Alpha, 정년의 Zeta, 장년의 Delta 넷뿐이다. 장년의 Zeta(옛 파일의 일기만)와 Beta에는 없다");
}
