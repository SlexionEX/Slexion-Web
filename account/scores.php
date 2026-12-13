<?php
/**
 * Slexion Account - 游戏战绩与排行榜
 * GET ?action=mine                    当前用户全部成绩（需登录）
 * GET ?action=board&game=2048         某游戏各榜单 Top10（公开）
 * GET ?action=board                   全部榜单 Top10（公开）
 */
require_once __DIR__ . '/config.php';

$action = trim($_GET['action'] ?? '');

header('Content-Type: application/json; charset=utf-8');

try {
    if ($action === 'mine') {
        $user = current_user();
        if ($user === null) {
            json_response(['success' => false, 'error' => '未登录']);
        }
        $stmt = db()->prepare('SELECT game, score_key, score, updated_at FROM game_scores WHERE user_id = ? ORDER BY game, score_key');
        $stmt->execute([$user['id']]);
        json_response(['success' => true, 'scores' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }

    if ($action === 'board') {
        $game = trim($_GET['game'] ?? '');
        // 各 score_key 的 Top 10
        if ($game !== '') {
            $stmt = db()->prepare('SELECT score_key FROM game_scores WHERE game = ? GROUP BY score_key ORDER BY MIN(score_key)');
            $stmt->execute([$game]);
        } else {
            $stmt = db()->query('SELECT score_key FROM game_scores GROUP BY score_key ORDER BY MIN(game), MIN(score_key)');
        }
        $keys = $stmt->fetchAll(PDO::FETCH_COLUMN);

        $boards = [];
        foreach ($keys as $k) {
            $q = db()->prepare('SELECT gs.score, u.username, gs.updated_at
                                FROM game_scores gs JOIN users u ON u.id = gs.user_id
                                WHERE gs.score_key = ?
                                ORDER BY gs.score DESC LIMIT 10');
            $q->execute([$k]);
            $rows = $q->fetchAll(PDO::FETCH_ASSOC);
            if (!$rows) continue;
            $boards[] = [
                'score_key' => $k,
                'game' => $rows ? '' : '', // 填充在下面
                'entries' => array_map(function ($r) {
                    return ['username' => $r['username'], 'score' => (int)$r['score'], 'updated_at' => $r['updated_at']];
                }, $rows),
            ];
        }
        // 补充 game 名
        $gq = db()->query('SELECT score_key, game FROM game_scores GROUP BY score_key, game');
        $keyGame = [];
        foreach ($gq->fetchAll(PDO::FETCH_ASSOC) as $row) $keyGame[$row['score_key']] = $row['game'];
        foreach ($boards as &$b) $b['game'] = $keyGame[$b['score_key']] ?? '';
        unset($b);
        json_response(['success' => true, 'boards' => $boards]);
    }

    json_response(['success' => false, 'error' => '未知操作']);
} catch (Exception $e) {
    json_response(['success' => false, 'error' => '查询失败']);
}
