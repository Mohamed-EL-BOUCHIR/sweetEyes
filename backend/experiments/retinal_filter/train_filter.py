
from pathlib import Path

import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers


# 1. Configuration

ROOT = Path(__file__).resolve().parent

DATASET = ROOT / "dataset"
MODELS = ROOT / "models"
RESULTS = ROOT / "results"

IMAGE_SIZE = (224, 224)
BATCH_SIZE = 16
EPOCHS = 15
SEED = 42

CLASS_NAMES = ["non_retinal", "retinal"]

keras.utils.set_random_seed(SEED)


# 2. Load the dataset

def load_dataset(split):

    dataset = keras.utils.image_dataset_from_directory(
        DATASET / split,
        class_names=CLASS_NAMES,
        label_mode="binary",
        color_mode="rgb",
        image_size=IMAGE_SIZE,
        batch_size=BATCH_SIZE,
        shuffle=(split == "train"),
        seed=SEED
    )

    return dataset.prefetch(tf.data.AUTOTUNE)


# 3. Build the model

def build_model():

    backbone = keras.applications.MobileNetV2(
        input_shape=(224, 224, 3),
        include_top=False,
        weights="imagenet",
        pooling="avg"
    )

    # Freeze the pretrained weights
    backbone.trainable = False

    # Input layer
    inputs = keras.Input(
        shape=(224, 224, 3),
        name="image"
    )

    # Normalize pixel values to [-1, 1]
    x = layers.Rescaling(
        scale=1.0 / 127.5,
        offset=-1
    )(inputs)

    # Extract image features
    x = backbone(x, training=False)

    # Reduce overfitting
    x = layers.Dropout(0.2)(x)

    # Binary classification head
    outputs = layers.Dense(
        1,
        activation="sigmoid",
        name="retinal_score"
    )(x)

    model = keras.Model(
        inputs=inputs,
        outputs=outputs,
        name="retinal_filter"
    )

    # Configure the training process
    model.compile(
        optimizer=keras.optimizers.Adam(
            learning_rate=0.001
        ),
        loss="binary_crossentropy",
        metrics=[
            "accuracy",
            keras.metrics.Precision(name="precision"),
            keras.metrics.Recall(name="recall")
        ]
    )

    return model


# 4. Training

def main():

    MODELS.mkdir(exist_ok=True)
    RESULTS.mkdir(exist_ok=True)

    train_ds = load_dataset("train")
    val_ds = load_dataset("val")

    model = build_model()

    model.summary()

    callbacks = [
        keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=3,
            restore_best_weights=True
        ),

        keras.callbacks.CSVLogger(
            str(RESULTS / "training_history.csv")
        ),

        keras.callbacks.ModelCheckpoint(
            filepath=str(
                MODELS / "mobilenetv2_filter.keras"
            ),
            monitor="val_loss",
            save_best_only=True
        )
    ]

    model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=EPOCHS,
        callbacks=callbacks
    )

    output_path = MODELS / "mobilenetv2_filter.keras"

    model.save(output_path)

    print("\nTraining completed.")
    print(f"Model saved to: {output_path}")


if __name__ == "__main__":
    main()
