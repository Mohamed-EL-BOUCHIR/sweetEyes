import json


def parse_stored_scores(
    raw_scores: str | None
) -> list[float] | None:

    if raw_scores is None:
        return None

    scores = json.loads(raw_scores)

    if isinstance(scores, dict):

        expected_keys = {str(i) for i in range(5)}

        if set(scores.keys()) != expected_keys:
            raise ValueError("Invalid score keys")

        scores = [
            scores[str(i)]
            for i in range(5)
        ]

    if (
        not isinstance(scores, list)
        or len(scores) != 5
        or any(
            type(score) not in (int, float)
            or not 0 <= score <= 1
            for score in scores
        )
    ):
        raise ValueError("Invalid classification scores")

    return [float(score) for score in scores]
